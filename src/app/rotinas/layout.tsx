import type { Metadata } from "next";
import type { ReactNode } from "react";
import RequireLogin from "@/components/require-login";

export const metadata: Metadata = { title: "Rotinas da MIKA", robots: { index: false } };

export default function Layout({ children }: { children: ReactNode }) {
  return <RequireLogin next="/rotinas">{children}</RequireLogin>;
}
