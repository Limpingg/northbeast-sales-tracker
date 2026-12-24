import { easternDateKey, fromThisSite, notFromThisSite, trackerSaveGate, trackerSavesOn } from "@/lib/gate";
import { readNorthBeastDay, readNorthBeastYesterday, saveNorthBeast } from "@/lib/northbeast";
import { siteSettings } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const noStore = { "Cache-Control": "no-store, no-cache, must-revalidate" };
// Fields the trackers can change, and whether they're dollars.
const FIELDS: Record<string, boolean> = {
  "Voice Lines": false,
  BTS: false,
  Upgrades: false,
  HINT: false,
  Prepaid: false,
  "T-Life Transactions": false,
  "P360 - Units Sold": false,
  Trackers: false,
  "Rate plan upgrades": false,
  "T-Mobile Visa": false,
  "Devices sold": false,
  Accessories: true,
  "DOTS GP": true,
};

// Live numbers for the page (public/tracker-v2.html). The page saves through
// POST below.
// ?day=yesterday reads the day before, for My team.
// ?site=1 is the page asking for this site's own settings (lib/site.ts).
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  if (query.get("site") === "1") return Response.json({ site: siteSettings() }, { headers: noStore });
  const yesterday = query.get("day") === "yesterday";
  const result = await (yesterday ? readNorthBeastYesterday() : readNorthBeastDay());
  return Response.json(
    { ...result, canSave: trackerSavesOn },
    { status: result.success ? 200 : 503, headers: noStore },
  );
}

// Saves into the real tracker. Off (503) until a save PIN is set.
export async function POST(request: Request) {
  if (!fromThisSite(request)) return notFromThisSite();
  const denied = await trackerSaveGate(request);
  if (denied) return denied;
  const bad = (error: string, status = 400) =>
    Response.json({ success: false, sent: "no", error }, { status, headers: noStore });
  const text = await request.text().catch(() => "");
  if (!text || text.length > 4000) return bad("Bad request");
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text);
  } catch {
    return bad("Bad request");
  }
  if (!body || typeof body !== "object" || !body.steps || typeof body.steps !== "object") return bad("Bad request");
  const { rep, date, changeId } = body;
  const steps = Object.entries(body.steps as Record<string, unknown>);
  if (typeof rep !== "string" || typeof changeId !== "string" || !/^v2-[0-9a-f-]{36}$/.test(changeId))
    return bad("Bad request");
  if (date !== easternDateKey()) return bad("It's a new day. Refresh the page first.", 409);
  if (!steps.length) return bad("Nothing changed.");
  for (const [field, step] of steps) {
    if (!Object.hasOwn(FIELDS, field) || typeof step !== "number" || !Number.isFinite(step) || !step)
      return bad("Bad request");
    const money = FIELDS[field];
    if (Math.abs(step) > (money ? 50_000 : 200)) return bad(`That change to ${field} is too big.`);
    if (money ? Math.abs(step * 100 - Math.round(step * 100)) > 1e-6 : !Number.isInteger(step)) return bad("Bad request");
  }
  const result = await saveNorthBeast(rep, date, Object.fromEntries(steps) as Record<string, number>, changeId, body.again === true);
  return Response.json(result, { status: result.success ? 200 : result.status, headers: noStore });
}
