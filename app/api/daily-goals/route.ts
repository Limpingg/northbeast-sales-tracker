import { hubGet, hubHasRep } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

// One rep's goals for today, from the Performance Hub. Only for the people
// named in PERFORMANCE_HUB_REPS, so this can't be used to look anyone else up.
export async function GET(request: Request) {
  const rep = new URL(request.url).searchParams.get("rep") || "";
  if (!hubHasRep(rep))
    return Response.json(
      { success: false, error: "No goals for that name here." },
      { status: 404, headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } },
    );
  return hubGet("/api/daily-goals", `?rep=${encodeURIComponent(rep)}`);
}
