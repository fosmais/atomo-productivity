import type { MetadataRoute } from "next";

/** Lets people add MYRYRA to the home screen (required for notices on iPhone). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MYRYRA",
    short_name: "MYRYRA",
    description: "Metas que viram agenda. Progresso que se prova.",
    start_url: "/hoje",
    scope: "/",
    display: "standalone",
    background_color: "#070b1a",
    theme_color: "#070b1a",
    lang: "pt-BR",
    icons: [
      { src: "/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
