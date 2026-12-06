import type { Metadata } from "next";
import { Suspense } from "react";
import YearReviewStories from "./year-review-stories";

export const metadata: Metadata = { title: "Retrospectiva | MYRYRA", robots: { index: false, follow: false } };

export default function RetrospectivaPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-[#08061a]" />}>
      <YearReviewStories />
    </Suspense>
  );
}
