import type { Metadata } from "next";
import { Suspense } from "react";
import BuddyInviteClient from "./invite-client";

export const metadata: Metadata = { title: "Convite para dupla de meta | MYRYRA", robots: { index: false, follow: false } };

export default function BuddyInvitePage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#0C0816]" />}>
      <BuddyInviteClient params={params} />
    </Suspense>
  );
}
