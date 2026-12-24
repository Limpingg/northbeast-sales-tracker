// Reads the home store's numbers for today from the NorthBeast tracker over
// its sync API, server to server, with the key from the environment
// variable NORTHBEAST_INGEST_KEY. The one writer is saveNorthBeast at the
// bottom, used by the page through app/api/tracker-v2/route.ts. It's off until
// NORTHBEAST_SAVE_PIN_SHA256 is set.
//
// This file came from a larger site. The names and notes below call that site
// the hub.
import { easternDateKey } from "./gate";

// The live tracker's address comes from the environment variable
// NORTHBEAST_BASE_URL. It must be https, so the key never goes out in the
// clear (plain http is allowed only for a test server on this machine). A bad
// address reads as "" and every read says so.
function baseUrl(raw: string) {
  try {
    const url = new URL(raw.trim());
    const local = url.hostname === "127.0.0.1" || url.hostname === "localhost";
    return url.protocol === "https:" || (local && url.protocol === "http:") ? url.origin : "";
  } catch {
    return "";
  }
}
const ADDRESS = (process.env.NORTHBEAST_BASE_URL || "").trim();
const BASE_URL = baseUrl(ADDRESS);
const KEY = (process.env.NORTHBEAST_INGEST_KEY || "").trim();
// The home store's number in the tracker, from the environment variable
// NORTHBEAST_STORE. Live numbers and saves are for this one store.
const STORE = ((value) => (/^\d{1,8}$/.test(value) ? value : ""))((process.env.NORTHBEAST_STORE || "").trim());
const TIMEOUT_MS = 10_000;
const MAX_BODY_CHARS = 1_000_000;
// The tracker's owner was told the day's numbers are cached for about a minute.
const ENTRIES_TTL_MS = 60_000;
const SCHEMA_TTL_MS = 10 * 60_000;
// A failed read is kept for a bit too, so open phones don't hit NorthBeast on
// every poll while it's down or the sync isn't turned on yet.
const FAILURE_TTL_MS = 30_000;

// The hub's tracker fields, each with the NorthBeast labels it matches, best
// match first. They're compared lowercased with punctuation dropped. A
// metric's key is only tried for a field when no metric's label matched it.
const HUB_METRICS: Record<string, string[]> = {
  "Voice Lines": ["voice lines", "voice line", "voice"],
  BTS: ["bts"],
  Upgrades: ["upgrades", "upgrade"],
  HINT: ["hint", "hsi", "home internet"],
  "Devices sold": ["devices sold", "devices"],
  "IPHONE PRE-ORDER": ["iphone pre orders", "iphone pre order", "iphone preorders", "pre orders"],
  Accessories: ["accessories", "accessory", "accessories revenue", "accessory revenue"],
  "P360 - Units Sold": ["p360 units sold", "p360 units", "p360"],
  "T-Mobile Visa": ["t mobile visa", "tmobile visa", "visa"],
  "Re-Rates Per Line": ["re rates per line", "re rates", "rerates"],
  "T-Life Transactions": ["t life transactions", "t life", "tlife"],
  Trackers: ["trackers", "tracker"],
  Calls: ["calls"],
  Prepaid: ["prepaid"],
  "DOTS GP": ["dots gp", "gp", "gross profit"],
};
// Fields in dollars. A NorthBeast metric only fills a field of its own kind.
const MONEY_FIELDS = new Set(["Accessories", "DOTS GP"]);
// Labels that never fill a field until the tracker's owner confirms what they mean. They
// show under their own names.
const HELD_LABELS = new Set(["rate plan upgrades"]);
// Set to true if the tracker's owner says NorthBeast counts HINT inside BTS, the way
// TCC does. The hub keeps them apart (Boxes adds BTS and HINT).
const BTS_INCLUDES_HINT = false;

const UNSAFE_NAMES = new Set(["__proto__", "constructor", "prototype"]);

// The roster: people to list first, under the names written here. No names are
// kept in this file. They come from the optional environment variable
// NORTHBEAST_ROSTER, full names with commas between them. With it empty,
// everyone shows under the tracker's own name, in the tracker's order.
const rosterPairs = (process.env.NORTHBEAST_ROSTER || "")
  .split(",")
  .slice(0, 200)
  .map((item) => item.split("=").map((part) => part.trim().slice(0, 80)))
  .filter(([name]) => name && !UNSAFE_NAMES.has(name));
const hubRoster = [...new Set(rosterPairs.map(([name]) => name))];
// NorthBeast names that aren't the hub's tracker name or a first and last
// name match, lowercased. In NORTHBEAST_ROSTER, write one as
// "Roster Name=Name In The Tracker".
const NAME_ALIASES: Record<string, string> = Object.create(null);
for (const [name, alias] of rosterPairs)
  if (alias) NAME_ALIASES[alias.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()] = name;

export type OtherNumber = { key: string; label: string; value: number; money: boolean };

export type NorthBeastDay = {
  success: true;
  source: "northbeast";
  date: string;
  // Hub roster first, then anyone else NorthBeast has at the home store today.
  people: string[];
  // Person -> Box Tracker field -> today's number. A field with no number
  // today is left out.
  reps: Record<string, Record<string, number>>;
  // NorthBeast metrics with no Box Tracker field, by person.
  other: Record<string, OtherNumber[]>;
  // The Box Tracker fields NorthBeast has. The page hides the rest rather
  // than show a 0 nobody can log.
  fields: string[];
  // When a number last changed in NorthBeast today, if it says.
  lastChange: string | null;
  // When the hub read NorthBeast.
  readAt: string;
};

export type NorthBeastFailure = {
  success: false;
  source: "northbeast";
  state:
    | "not_configured"
    | "bad_address"
    | "not_set_up"
    | "bad_key"
    | "blocked"
    | "busy"
    | "unavailable";
  error: string;
};

export type NorthBeastResult = NorthBeastDay | NorthBeastFailure;

type Metric = { key: string; label: string; money: boolean };
type Schema = {
  metrics: Metric[];
  people: { id: string; name: string }[];
};

const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function fail(state: NorthBeastFailure["state"]): NorthBeastFailure {
  const messages: Record<NorthBeastFailure["state"], string> = {
    not_configured: "The NorthBeast address, key or store number isn't set yet.",
    bad_address: "The NorthBeast address isn't a valid https link.",
    not_set_up: "NorthBeast hasn't turned its sync on yet.",
    bad_key: "NorthBeast didn't accept this site's key.",
    blocked: "NorthBeast turned this site's read away.",
    busy: "NorthBeast is busy. Trying again shortly.",
    unavailable: "Couldn't reach NorthBeast.",
  };
  return { success: false, source: "northbeast", state, error: messages[state] };
}

function stateForStatus(status: number): NorthBeastFailure["state"] {
  if (status === 503) return "not_set_up";
  if (status === 401) return "bad_key";
  if (status === 403) return "blocked";
  if (status === 429) return "busy";
  return "unavailable";
}

class UpstreamError extends Error {
  constructor(readonly state: NorthBeastFailure["state"]) {
    super(state);
  }
}

async function send(path: string, body?: unknown) {
  const response = await fetch(`${BASE_URL}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Authorization: `Bearer ${KEY}`,
      Accept: "application/json",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    // Never follow a redirect: it could carry the key to another address.
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await response.text();
  if (text.length > MAX_BODY_CHARS) throw new UpstreamError("unavailable");
  return { status: response.status, text };
}

async function getJson(path: string): Promise<unknown> {
  const { status, text } = await send(path);
  if (status !== 200) throw new UpstreamError(stateForStatus(status));
  return JSON.parse(text);
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const idOf = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";
const textOf = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, 80) : "");

function parseSchema(body: unknown): Schema | null {
  if (!isRecord(body) || !Array.isArray(body.metrics) || !Array.isArray(body.people)) return null;
  const metrics = body.metrics
    .slice(0, 200)
    .filter(isRecord)
    .map((m) => ({ key: idOf(m.key), label: textOf(m.label), money: m.kind === "money" }))
    .filter((m) => m.key);
  const people = body.people
    .slice(0, 200)
    .filter(isRecord)
    .map((p) => ({ id: idOf(p.id), name: textOf(p.name) }))
    .filter((p) => p.id && p.name);
  return { metrics, people };
}

// NorthBeast metric key -> Box Tracker field. Labels are matched for every
// field first, then keys for the fields still open. When two metrics match a
// field equally well, neither fills it and both show under their own names.
function mapMetrics(metrics: Metric[]) {
  const fieldFor = new Map<string, string>();
  const open = new Set(Object.keys(HUB_METRICS));
  const byLabel = (m: Metric) => norm(m.label);
  const byKey = (m: Metric) => norm(m.key);
  for (const nameOf of [byLabel, byKey]) {
    for (const field of [...open]) {
      const aliases = HUB_METRICS[field];
      let rank = Infinity;
      let found: string[] = [];
      for (const metric of metrics) {
        if (fieldFor.has(metric.key) || HELD_LABELS.has(norm(metric.label))) continue;
        if (metric.money !== MONEY_FIELDS.has(field)) continue;
        const r = aliases.indexOf(nameOf(metric));
        if (r === -1 || r > rank) continue;
        if (r < rank) found = [];
        rank = r;
        found.push(metric.key);
      }
      if (found.length === 1) {
        fieldFor.set(found[0], field);
        open.delete(field);
      }
    }
  }
  return fieldFor;
}

// NorthBeast name -> the hub's tracker name, by full name, by first and last
// name (a first, middle and last name matches the same first and last name
// here), or by NAME_ALIASES. "" when none match.
function rosterNameFor(name: string) {
  const words = norm(name).split(" ").filter(Boolean);
  if (!words.length) return "";
  if (NAME_ALIASES[words.join(" ")]) return NAME_ALIASES[words.join(" ")];
  for (const hubName of hubRoster) {
    const hubWords = norm(hubName).split(" ");
    if (words.join(" ") === hubWords.join(" ")) return hubName;
    if (
      words.length > 1 &&
      words[0] === hubWords[0] &&
      words[words.length - 1] === hubWords[hubWords.length - 1]
    )
      return hubName;
  }
  return "";
}

// Picks the name each NorthBeast entry shows under. People in the schema
// (active at the home store) get a roster slot before anyone else with the same
// name. A roster name nobody matched goes to the one entry left with the same
// first name, if there's exactly one. Everyone else keeps their NorthBeast
// name, numbered if it repeats.
function assignNames(found: { name: string; active: boolean }[]) {
  const order = found.map((_, i) => i).sort((a, b) => Number(found[b].active) - Number(found[a].active));
  const result: string[] = found.map(() => "");
  const used = new Set<string>();
  for (const i of order) {
    const hubName = rosterNameFor(found[i].name);
    if (hubName && !used.has(hubName)) {
      result[i] = hubName;
      used.add(hubName);
    }
  }
  const firstOf = (name: string) => norm(name).split(" ")[0] || "";
  for (const hubName of hubRoster) {
    if (used.has(hubName)) continue;
    const left = order.filter((i) => !result[i] && firstOf(found[i].name) === firstOf(hubName));
    if (left.length === 1) {
      result[left[0]] = hubName;
      used.add(hubName);
    }
  }
  for (const i of order) {
    if (result[i]) continue;
    let name = found[i].name;
    for (let n = 2; used.has(name) || hubRoster.includes(name); n++) name = `${found[i].name} (${n})`;
    result[i] = name;
    used.add(name);
  }
  return result;
}

let schemaCache: { at: number; schema: Schema } | null = null;

async function readSchema(): Promise<Schema> {
  if (schemaCache && Date.now() - schemaCache.at < SCHEMA_TTL_MS) return schemaCache.schema;
  const schema = parseSchema(await getJson(`/api/ingest/schema?store=${STORE}`));
  if (!schema) throw new UpstreamError("unavailable");
  schemaCache = { at: Date.now(), schema };
  return schema;
}

// Everyone's numbers for the day, each with the name the hub shows.
async function readEntries(date: string) {
  const schema = await readSchema();
  const body = await getJson(`/api/ingest/entries?store=${STORE}&date=${encodeURIComponent(date)}`);
  if (!isRecord(body) || !Array.isArray(body.entries)) throw new UpstreamError("unavailable");
  // Numbers for another store or day would be wrong here, so don't show them.
  if ((body.store != null && idOf(body.store) !== STORE) || (body.date != null && body.date !== date))
    throw new UpstreamError("unavailable");
  const nameById = new Map(schema.people.map((p) => [p.id, p.name]));
  const entries = body.entries
    .slice(0, 200)
    .filter(isRecord)
    .filter((entry) => isRecord(entry.values))
    .map((entry) => {
      const id = idOf(entry.personId);
      const name = nameById.get(id) || textOf(entry.name);
      return { entry, id, name, active: nameById.has(id) };
    })
    .filter((e) => e.name && !UNSAFE_NAMES.has(e.name));
  return { schema, fieldFor: mapMetrics(schema.metrics), entries, names: assignNames(entries) };
}

async function load(date: string): Promise<NorthBeastResult> {
  if (KEY.length < 32 || !STORE || !ADDRESS) return fail("not_configured");
  if (!BASE_URL) return fail("bad_address");
  try {
    const { schema, fieldFor, entries, names } = await readEntries(date);
    const metricByKey = new Map(schema.metrics.map((m) => [m.key, m]));

    const people: string[] = [...hubRoster];
    const reps = new Map<string, Record<string, number>>(hubRoster.map((name) => [name, {}]));
    const other = new Map<string, OtherNumber[]>();
    let lastChange = 0;

    entries.forEach(({ entry }, i) => {
      const name = names[i];
      if (!people.includes(name)) people.push(name);
      const mine: Record<string, number> = reps.get(name) || {};
      reps.set(name, mine);
      for (const [key, raw] of Object.entries(entry.values as Record<string, unknown>)) {
        if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0 || raw > 1_000_000) continue;
        const value = Math.round(raw * 100) / 100;
        const field = fieldFor.get(key);
        if (field) mine[field] = value;
        else {
          const metric = metricByKey.get(key);
          const list = other.get(name) || [];
          list.push({
            key: key.slice(0, 80),
            label: metric?.label || key.slice(0, 80),
            value,
            money: Boolean(metric?.money),
          });
          other.set(name, list);
        }
      }
      if (BTS_INCLUDES_HINT && mine.BTS != null && mine.HINT != null)
        mine.BTS = Math.max(0, mine.BTS - mine.HINT);
      if (isRecord(entry.updatedAt))
        for (const stamp of Object.values(entry.updatedAt)) {
          const ms = typeof stamp === "string" ? Date.parse(stamp) : NaN;
          if (Number.isFinite(ms) && ms > lastChange) lastChange = ms;
        }
    });

    return {
      success: true,
      source: "northbeast",
      date,
      people,
      reps: Object.fromEntries(reps),
      other: Object.fromEntries(other),
      fields: [...new Set(fieldFor.values())],
      lastChange: lastChange ? new Date(lastChange).toISOString() : null,
      readAt: new Date().toISOString(),
    };
  } catch (error) {
    // The key may have changed with the people or metrics, so read the
    // schema fresh next time too.
    schemaCache = null;
    return fail(error instanceof UpstreamError ? error.state : "unavailable");
  }
}

let dayCache: { at: number; date: string; result: NorthBeastResult } | null = null;
let inFlight: { date: string; result: Promise<NorthBeastResult> } | null = null;

export function readNorthBeastDay(): Promise<NorthBeastResult> {
  const date = easternDateKey();
  if (dayCache && dayCache.date === date) {
    const ttl = dayCache.result.success ? ENTRIES_TTL_MS : FAILURE_TTL_MS;
    if (Date.now() - dayCache.at < ttl) return Promise.resolve(dayCache.result);
  }
  if (inFlight && inFlight.date === date) return inFlight.result;
  const result = load(date).then((value) => {
    dayCache = { at: Date.now(), date, result: value };
    if (inFlight?.result === result) inFlight = null;
    return value;
  });
  inFlight = { date, result };
  return result;
}

// Yesterday (Eastern), for My team on tracker version 2. Read only. Kept a few
// minutes: the day is over, but a late fix can still change it.
const YESTERDAY_TTL_MS = 5 * 60_000;
let yesterdayRead: { at: number; date: string; result: Promise<NorthBeastResult> } | null = null;

export async function readNorthBeastYesterday(): Promise<NorthBeastResult> {
  const today = new Date(`${easternDateKey()}T12:00:00Z`);
  const date = new Date(today.getTime() - 86_400_000).toISOString().slice(0, 10);
  if (yesterdayRead?.date === date) {
    const { at, result } = yesterdayRead;
    const value = await result;
    if (Date.now() - at < (value.success ? YESTERDAY_TTL_MS : FAILURE_TTL_MS)) return value;
  }
  yesterdayRead = { at: Date.now(), date, result: load(date) };
  return yesterdayRead.result;
}

export type SaveResult =
  | { success: true; values: Record<string, number> }
  // sent: "no" means nothing was saved; "maybe" means the answer never came
  // back, so the same changeId has to be sent again rather than a new one.
  | { success: false; status: number; sent: "no" | "maybe"; error: string };

// Adds steps ("one more voice line", "$50 less GP") to one person's numbers
// for today, by the rules of NorthBeast's sync API. NorthBeast ignores
// a changeId it has already applied, so sending the same save again is safe.
// "Rate plan upgrades" is allowed here because it's NorthBeast's own number.
export async function saveNorthBeast(
  rep: string,
  date: string,
  steps: Record<string, number>,
  changeId: string,
  // The same save sent again after its answer got lost.
  again = false,
): Promise<SaveResult> {
  const no = (status: number, error: string): SaveResult => ({ success: false, status, sent: "no", error });
  if (KEY.length < 32 || !STORE || !ADDRESS) return no(503, fail("not_configured").error);
  if (!BASE_URL) return no(503, fail("bad_address").error);
  let posted = false;
  try {
    const { schema, fieldFor, entries, names } = await readEntries(date);
    const at = names.indexOf(rep);
    if (at === -1 || !entries[at].active) return no(400, "That person isn't on the tracker's list for this store.");
    const wanted = Object.entries(steps).map(([field, step]) => {
      const held = schema.metrics.filter((m) => HELD_LABELS.has(norm(m.label)) && norm(m.label) === norm(field));
      const key = held.length === 1 ? held[0].key : [...fieldFor].find(([, f]) => f === field)?.[0];
      return { field, step, metric: schema.metrics.find((m) => m.key === key) };
    });
    const missing = wanted.find((w) => !w.metric);
    if (missing) return no(400, `The tracker doesn't have ${missing.field}.`);

    let values = entries[at].entry.values as Record<string, unknown>;
    for (let attempt = 0; attempt < 4; attempt++) {
      const changes = [];
      for (const { field, step, metric } of wanted) {
        const raw = values[metric!.key];
        const from = typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
        const max = metric!.money ? 50_000 : 200;
        let to = Math.round((from + step) * 100) / 100;
        // The first send may have gone through, which leaves less room for the
        // step. NorthBeast skips a changeId it already has, so just stay in range.
        if (again) to = Math.min(max, Math.max(0, to));
        if (to < 0 || to > max) return no(400, `${field} can't be ${to}.`);
        changes.push({ metric: metric!.key, from, to });
      }
      posted = true;
      const reply = await send("/api/ingest/entries", {
        store: STORE,
        date,
        personId: entries[at].id,
        changeId,
        changes,
        sentAt: new Date().toISOString(),
      });
      let body: unknown = null;
      try {
        body = JSON.parse(reply.text);
      } catch {}
      if (reply.status === 200) {
        dayCache = null;
        const entry = isRecord(body) && isRecord(body.entry) ? body.entry : body;
        if (!isRecord(entry) || !isRecord(entry.values))
          return { success: false, status: 502, sent: "maybe", error: "The tracker's answer didn't make sense. Try again." };
        const saved: Record<string, number> = {};
        for (const { field, metric } of wanted) {
          const value = entry.values[metric!.key];
          if (typeof value === "number") saved[field] = value;
        }
        return { success: true, values: saved };
      }
      // Someone changed a number in between: put the same step on top of it.
      const current = isRecord(body) && isRecord(body.entry) ? body.entry.values : null;
      if (reply.status === 409 && isRecord(current)) {
        values = current;
        posted = false;
        continue;
      }
      if (reply.status === 422)
        return no(422, "That number was logged in NorthBeast itself, so it can only be lowered there.");
      if (reply.status >= 400 && reply.status < 500)
        return no(502, stateForStatus(reply.status) === "unavailable" ? "The tracker didn't accept that save." : fail(stateForStatus(reply.status)).error);
      return { success: false, status: 502, sent: "maybe", error: "The tracker had a problem. Try again." };
    }
    return no(409, "Someone else is changing these numbers. Try again.");
  } catch (error) {
    schemaCache = null;
    return {
      success: false,
      status: 502,
      sent: posted ? "maybe" : "no",
      error: fail(error instanceof UpstreamError ? error.state : "unavailable").error,
    };
  }
}
