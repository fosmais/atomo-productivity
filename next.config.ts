import type { NextConfig } from "next";

// Baseline browser protections for every response (HSTS is already added by Vercel).
// No full script CSP yet: inline theme bootstrap and payment redirects would need nonces first.
const securityHeaders = [
  // Clickjacking: only MYRYRA itself may frame MYRYRA pages.
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self' https:" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Voice notes (microphone) and "near me" (geolocation) stay available to MYRYRA only; card wallets only inside the Paddle checkout.
  { key: "Permissions-Policy", value: 'camera=(), microphone=(self), geolocation=(self), payment=(self "https://buy.paddle.com" "https://sandbox-buy.paddle.com"), usb=(), interest-cohort=()' },
];

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
