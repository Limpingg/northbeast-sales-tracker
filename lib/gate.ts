// What the tracker route needs before it saves: today's date in Eastern time,
// a check that the request came from this site's own page, and the save PIN.
import { createHash, timingSafeEqual } from "node:crypto";

// "2026-10-31" in Eastern time, built from the date's parts so it doesn't
// depend on how a runtime's locale data writes en-CA dates.
export function easternDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

// Saves only come from this site's own page. A browser adds an Origin header
// to every POST, and a page can't change that header or the Host header. So
// the two have to name the same host and port, or the save is refused. That
// turns away a page on any other site, a request with no Origin, and "null".
//
// What this relies on: the Host header. Vercel only sends a request to this
// project when Host is one of the project's own domains, and it passes on the
// domain the visitor used, custom domain included. X-Forwarded-Host is not
// read. On Vercel it is the same value, and on a server with no proxy in front
// a caller can send any value in it. request.url is not read either: outside
// Vercel it holds the server's own address, not the visitor's.
//
// Plain http is only accepted on localhost and 127.0.0.1, for a run on your
// own computer. Everywhere else the page has to be on https.
//
// This is a speed bump, not a lock. It stops other websites from saving
// through a visitor's browser. A script can send any Origin and Host it likes,
// so the save PIN below is the real lock.
export function fromThisSite(request: Request) {
  const origin = request.headers.get("origin") || "";
  const host = (request.headers.get("host") || "").trim().toLowerCase();
  if (!host) return false;
  try {
    const from = new URL(origin);
    // A real Origin is a scheme, a host and maybe a port, nothing else.
    if (from.origin !== origin) return false;
    const local = from.hostname === "localhost" || from.hostname === "127.0.0.1";
    if (from.protocol !== "https:" && !(local && from.protocol === "http:")) return false;
    return from.host === host;
  } catch {
    return false;
  }
}
export const notFromThisSite = () =>
  Response.json(
    { success: false, sent: "no", error: "Open this page on its own site to do that." },
    { status: 403 },
  );

// The PIN for saving into NorthBeast. Only its SHA-256 is kept, in the
// environment variable NORTHBEAST_SAVE_PIN_SHA256. With none set, saving is
// off.
const savePinHash = (process.env.NORTHBEAST_SAVE_PIN_SHA256 || "").trim().toLowerCase();
export const trackerSavesOn = /^[0-9a-f]{64}$/.test(savePinHash);

// Too many wrong PINs: 8 inside 15 minutes locks saving until the 15 minutes
// are up, even for the right PIN.
//
// The count lives in this server's memory, with no database behind it. That is
// weaker than a shared count in two ways. It starts over at zero when the
// server restarts. And it is not shared between server instances: a host like
// Vercel can run several copies at once, and each keeps its own count. So
// someone can get more than 8 guesses. Use a long PIN.
const PIN_TRIES = 8;
const PIN_WINDOW_MS = 15 * 60 * 1000;
let fails = 0;
let since = 0;

// null when the PIN is right; otherwise the reply to send.
export async function trackerSaveGate(request: Request): Promise<Response | null> {
  if (!trackerSavesOn)
    return Response.json({ success: false, sent: "no", error: "Saving isn't turned on yet." }, { status: 503 });
  const pin = request.headers.get("x-tracker-pin") || "";
  const right =
    pin.length >= 4 &&
    timingSafeEqual(createHash("sha256").update(pin).digest(), Buffer.from(savePinHash, "hex"));
  const now = Date.now();
  const inWindow = now - since < PIN_WINDOW_MS;
  if (inWindow && fails >= PIN_TRIES)
    return Response.json(
      { success: false, sent: "no", error: "Too many wrong PINs. Try again in 15 minutes." },
      { status: 429 },
    );
  if (right) return null;
  // Only a real guess counts (a blank or short PIN is the page asking).
  if (pin.length >= 4) {
    if (inWindow) fails += 1;
    else {
      fails = 1;
      since = now;
    }
  }
  return Response.json({ success: false, sent: "no", error: "That PIN isn't right." }, { status: 401 });
}
