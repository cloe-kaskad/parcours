import type { MetadataRoute } from "next";

// L'application installable (brief du 22 novembre) : plein écran, portrait, couleurs de la charte.
// « / » redirige selon le rôle : /espace pour une cliente, /coach pour Cloé, /emilien pour Émilien.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Blocages & Intuition",
    short_name: "B&I",
    description: "L’espace des clientes de Blocages & Intuition.",
    lang: "fr",
    start_url: "/?source=application",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FAF6EF",
    theme_color: "#59114D",
    icons: [
      // Favicon du 29 novembre (design/assets/favicon) : le « b. » crème et rouge sur violet.
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
