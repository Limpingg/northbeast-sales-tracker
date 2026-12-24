import type { NextConfig } from "next";

// The page is one file, public/tracker-v2.html. These are the addresses it
// opens at.
const PAGE_PATHS = ["/", "/tracker-v2", "/tracker-v2.html"];

const nextConfig: NextConfig = {
  async headers() {
    return [
      // Nothing on this site belongs in search results.
      { source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      // Edits to the page show up within a minute, never stuck in a long cache.
      ...PAGE_PATHS.map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "public, max-age=0, s-maxage=60, must-revalidate" }],
      })),
    ];
  },
  // "/" and "/tracker-v2" show the page without changing the address, so a
  // query string such as ?sample stays where it is.
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", destination: "/tracker-v2.html" },
        { source: "/tracker-v2", destination: "/tracker-v2.html" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
