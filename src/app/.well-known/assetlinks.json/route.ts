import { NextResponse } from "next/server";

/**
 * Digital Asset Links: proves to Android that the MYRYRA app owns www.myryra.com, so the app opens full screen.
 * ANDROID_TWA_SHA256 = comma-separated SHA-256 signing certificate fingerprints (public values, from Play Console → App signing).
 */
export function GET() {
  const pkg = process.env.ANDROID_TWA_PACKAGE || "com.myryra.app";
  const fingerprints = (process.env.ANDROID_TWA_SHA256 ?? "").split(",").map(s => s.trim().toUpperCase())
    .filter(s => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s));
  const body = fingerprints.length
    ? [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: pkg, sha256_cert_fingerprints: fingerprints } }]
    : [];
  return NextResponse.json(body, { headers: { "Cache-Control": "public, max-age=3600" } });
}
