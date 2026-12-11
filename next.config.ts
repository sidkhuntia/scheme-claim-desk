import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Publishable key and backend URL only: both are safe in the browser. Nothing that grants
  // service_role ever goes here.
  env: {
    AMPLIFY_BACKEND_URL: process.env.AMPLIFY_BACKEND_URL,
    AMPLIFY_BACKEND_PUBLISHABLE_KEY: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
  },
  // Circulars are uploaded through a server action; the app's own upload limit is 10 MB.
  experimental: { serverActions: { bodySizeLimit: "11mb" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
