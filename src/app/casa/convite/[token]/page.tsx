import type { Metadata } from "next";
import { Suspense } from "react";
import HouseInviteClient from "./invite-client";

export const metadata: Metadata = { title: "Convite para a casa | MYRYRA", robots: { index: false, follow: false } };

export default function HouseInvitePage({ params }: { params: Promise<{ token: string }> }) {
  return <Suspense fallback={<main className="min-h-screen bg-[#0C0816]" />}><HouseInviteClient params={params} /></Suspense>;
}
