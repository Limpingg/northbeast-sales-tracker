// What this site knows from its own settings and never from the page's code:
// the addresses of the TCC dashboard and the live tracker, the links to the
// team's other tools, whether the Performance Hub is connected, whose goals it
// has, and extra links and phone numbers for Resources.
//
// Every setting is optional. With none set, the page leaves those parts out
// and nothing here reaches out to another site.
//
// Read this before turning the hub on: this site has no sign-in. Once
// PERFORMANCE_HUB_URL is set, anyone who can open this site can also read the
// hub's month numbers and the goals of the people named in
// PERFORMANCE_HUB_REPS, through the two routes that use hubGet.

const noStore = { "Cache-Control": "no-store, no-cache, must-revalidate" };

// A plain https address: no sign-in details, no query, no fragment. Anything
// else counts as not set, so a typo can't send requests somewhere odd. Plain
// http is only taken for localhost, and only where localToo says so, for a
// run on your own computer.
function address(value: string | undefined, localToo = false): string {
  const text = (value || "").trim();
  if (!text) return "";
  try {
    const url = new URL(text);
    const local =
      localToo && url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
    if (url.protocol !== "https:" && !local) return "";
    if (url.username || url.password || url.search || url.hash) return "";
    if (!/^[a-z0-9.-]+$/i.test(url.hostname) || !/^[\w/.-]*$/.test(url.pathname)) return "";
    return url.origin + url.pathname.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

// Full names, with commas or new lines between them.
function names(value: string | undefined): string[] {
  return [...new Set((value || "").split(/[,\n]/).map((name) => name.trim()))]
    .filter((name) => /^[\p{L} .'-]{2,60}$/u.test(name))
    .slice(0, 40);
}

// Extra phone numbers for Resources: JSON like [["Help desk","1-800-555-0100"]].
function phoneNumbers(value: string | undefined): [string, string][] {
  try {
    const list: unknown = JSON.parse((value || "").trim() || "[]");
    if (!Array.isArray(list)) return [];
    return list
      .filter(
        (row): row is [string, string] =>
          Array.isArray(row) &&
          typeof row[0] === "string" &&
          /^[\w /&.,'()-]{1,50}$/.test(row[0]) &&
          typeof row[1] === "string" &&
          /^[0-9-]{3,20}$/.test(row[1]),
      )
      .map((row): [string, string] => [row[0], row[1]])
      .slice(0, 12);
  } catch {
    return [];
  }
}

// Extra links for Resources: JSON like [["Call coach","https://calls.example.com","Your call queue"]].
// The note is optional.
function links(value: string | undefined): [string, string, string][] {
  const plain = (text: unknown, max: number): text is string =>
    typeof text === "string" && text.length <= max && /^[\w /&.,'()-]*$/.test(text);
  try {
    const list: unknown = JSON.parse((value || "").trim() || "[]");
    if (!Array.isArray(list)) return [];
    return list
      .filter((row) => Array.isArray(row) && plain(row[0], 50) && row[0] && plain(row[2] ?? "", 90))
      .map((row): [string, string, string] => [row[0], address(row[1]), row[2] ?? ""])
      .filter((row) => row[1])
      .slice(0, 8);
  } catch {
    return [];
  }
}

// Where the page reads every store's numbers from, in the visitor's browser.
const TCC = address(process.env.TCC_DASHBOARD_URL);
// The live tracker's sign-in page, for the buttons that open it. It is the
// same site this server reads today's numbers from.
const TRACKER = address(process.env.NORTHBEAST_BASE_URL);
// The Performance Hub's address for this server's own requests. It is never
// sent to a browser.
const HUB = address(process.env.PERFORMANCE_HUB_URL, true);
const HUB_REPS = names(process.env.PERFORMANCE_HUB_REPS);
// Addresses the page shows as links. Leave one empty and its link is left out.
const HUB_LINK = address(process.env.PERFORMANCE_HUB_LINK);
const PROMO_LINK = address(process.env.PROMO_FINDER_URL);
const NUMBERS = phoneNumbers(process.env.RESOURCE_NUMBERS);
const LINKS = links(process.env.RESOURCE_LINKS);

export const hubOn = Boolean(HUB);
export const hubHasRep = (name: string) => hubOn && HUB_REPS.includes(name);

// What the page asks for when it opens (GET /api/tracker-v2?site=1).
export function siteSettings() {
  return {
    tcc: TCC,
    tracker: TRACKER ? `${new URL(TRACKER).origin}/whoami` : "",
    hub: hubOn,
    reps: hubOn ? HUB_REPS : [],
    hubLink: HUB_LINK,
    promo: PROMO_LINK,
    numbers: NUMBERS,
    links: LINKS,
  };
}

// The hub's answers are kept for a minute (a failed try for 15 seconds), so a
// busy page here can't turn into a flood of requests there. Only the two paths below are ever asked
// for, with at most one name each, so this stays small.
const KEEP_MS = 60_000;
const KEEP_FAILED_MS = 15_000;
const kept = new Map<string, { at: number; status: number; text: string }>();

// Ask the Performance Hub for one of its JSON pages and pass the answer on.
// Only the two paths below, and only to the address in the settings.
export async function hubGet(path: "/api/performance" | "/api/daily-goals", query = ""): Promise<Response> {
  const json = (text: string, status: number) =>
    new Response(text, { status, headers: { "Content-Type": "application/json; charset=utf-8", ...noStore } });
  if (!hubOn)
    return json(JSON.stringify({ success: false, error: "The Performance Hub isn't connected to this site." }), 404);
  const key = path + query;
  const had = kept.get(key);
  if (had && Date.now() - had.at < (had.status === 200 ? KEEP_MS : KEEP_FAILED_MS)) return json(had.text, had.status);
  let status = 502;
  let text = JSON.stringify({ success: false, error: "Couldn't reach the Performance Hub." });
  try {
    const reply = await fetch(`${HUB}${path}${query}`, {
      cache: "no-store",
      redirect: "error",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
    const body = await reply.text();
    // Anything that isn't JSON, or is far too big, is treated as the hub being down.
    if (body.length <= 2_000_000 && reply.ok) {
      JSON.parse(body);
      status = 200;
      text = body;
    }
  } catch {
    // Keep the "couldn't reach" answer.
  }
  if (kept.size > 100) kept.clear();
  kept.set(key, { at: Date.now(), status, text });
  return json(text, status);
}
