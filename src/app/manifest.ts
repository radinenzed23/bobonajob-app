import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bob by BOBonajob",
    short_name: "Bob",
    description: "Your leads, ads and results from BOBonajob.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f5fb",
    theme_color: "#2a1f7f",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
