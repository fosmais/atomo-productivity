"use client";

import { useMemo } from "react";
import { qrSvgPath } from "@/lib/qr";

/** QR code drawn locally as SVG (black on white, so phones read it in any app theme). */
export default function QrCode({ value, label, size = 168 }: { value: string; label: string; size?: number }) {
  const qr = useMemo(() => { try { return qrSvgPath(value); } catch { return null; } }, [value]);
  if (!qr) return null;
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox={`0 0 ${qr.size} ${qr.size}`} shapeRendering="crispEdges" className="rounded-lg">
      <rect width={qr.size} height={qr.size} fill="#ffffff" />
      <path d={qr.d} fill="#000000" />
    </svg>
  );
}
