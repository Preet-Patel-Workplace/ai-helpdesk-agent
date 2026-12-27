import type { MetadataRoute } from "next";

// Describes the app to phones and browsers, for "Add to Home Screen".
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Helpdesk",
    short_name: "Helpdesk",
    description: "An IT helpdesk agent that answers from your own guides.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b2b26",
    theme_color: "#0b2b26",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      // Android cuts this one into its own shape, so the drawing has more space around it.
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
