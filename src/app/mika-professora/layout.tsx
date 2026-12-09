import type { ReactNode } from "react";
import RequireLogin from "@/components/require-login";

export default function Layout({ children }: { children: ReactNode }) {
  return <RequireLogin next="/mika-professora">{children}</RequireLogin>;
}
