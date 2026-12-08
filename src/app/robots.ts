import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/suporte-admin"] }],
    sitemap: "https://www.myryra.com/sitemap.xml",
  };
}
