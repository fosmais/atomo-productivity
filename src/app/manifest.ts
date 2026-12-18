import type { MetadataRoute } from "next";

/** Lets people add MYRYRA to the home screen (required for notices on iPhone). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MYRYRA",
    short_name: "MYRYRA",
    description: "Seu sonho, com data marcada.",
    id: "/hoje",
    start_url: "/hoje",
    scope: "/",
    display: "standalone",
    // Lets the site ask the browser whether the MYRYRA is already installed (getInstalledRelatedApps).
    related_applications: [{ platform: "webapp", url: "https://www.myryra.com/manifest.webmanifest" }],
    background_color: "#070b1a",
    theme_color: "#070b1a",
    lang: "pt-BR",
    orientation: "portrait",
    categories: ["productivity", "education", "lifestyle"],
    icons: [
      { src: "/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/app-icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Anotar", url: "/hoje?anotar=1", description: "Anote e pronto: tarefa, compromisso ou ideia" },
      { name: "Hoje", url: "/hoje", description: "Seu dia com a MIKA" },
      { name: "Planeja", url: "/journey", description: "Seus sonhos e missões" },
      { name: "Ensina", url: "/mika-professora", description: "Aprender com a MIKA" },
    ],
  };
}
