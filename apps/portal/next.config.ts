import type { NextConfig } from "next";

const apiUrl = process.env.API_URL ?? "http://localhost:4000";

export default {
  agentRules: false,
  experimental: { agentUpgrade: false },
  transpilePackages: ["@cod/core", "@cod/ui"],
  // The browser only talks to this site, so session cookies stay first-party.
  rewrites: async () => [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }],
} satisfies NextConfig;
