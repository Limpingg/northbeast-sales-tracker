import { hubGet } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

// The month so far, from the Performance Hub's saved copy of the TCC
// dashboard. Answers 404 until PERFORMANCE_HUB_URL is set (see lib/site.ts).
export async function GET() {
  return hubGet("/api/performance");
}
