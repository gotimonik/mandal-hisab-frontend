import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `npm run dev` opened from the Android emulator app (npm run cap:sync:android-local): without this Next.js
  // refuses that address its scripts, so the page shows but no button works. Not used in production.
  allowedDevOrigins: ["10.0.2.2"],
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  experimental: {
    // Expense bills/invoices (max 5 MB) are uploaded through a Server Action.
    serverActions: { bodySizeLimit: "6mb" },
    // Note: don't turn on `inlineCss` — it puts ~150 KB of CSS in <head> before the title and
    // Open Graph tags, and WhatsApp's link preview only reads the start of the page.
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // One address for search engines: www.mandalhisab.com → mandalhisab.com (same path and query).
  async redirects() {
    return [{ source: "/:path*", has: [{ type: "host", value: "www.mandalhisab.com" }], destination: "https://mandalhisab.com/:path*", permanent: true }];
  },
  async headers() {
    return [
      // Personal Hisab offline (public/sw.js): always check for a new version of the worker
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // the microphone only for the site itself: voice entry on collection day
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default nextConfig;
