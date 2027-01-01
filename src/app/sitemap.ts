import type { MetadataRoute } from "next";
import { DREAMS } from "@/lib/dreams/catalog";

const BASE = "https://www.myryra.com";

/** Public pages only (app pages need login and stay out of search). */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${BASE}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE}/combinado`, changeFrequency: "monthly", priority: 0.9 },
    { url: `${BASE}/casa`, changeFrequency: "monthly", priority: 0.9 },
    { url: `${BASE}/sonhos`, changeFrequency: "monthly", priority: 0.9 },
    ...DREAMS.map(d => ({ url: `${BASE}/sonhos/${d.slug}`, changeFrequency: "monthly" as const, priority: 0.8 })),
    { url: `${BASE}/planos`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE}/privacidade`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE}/tina/privacidade`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE}/termos`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE}/reembolso`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
