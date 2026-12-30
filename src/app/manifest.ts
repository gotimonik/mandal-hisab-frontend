import type { MetadataRoute } from "next";
import { site } from "@/config/site";

/** Lets people add MandalHisab to their phone's home screen and open it like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: site.name,
    short_name: site.name,
    description: site.description,
    start_url: "/start?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f9f8fe",
    theme_color: "#4f39d6",
    lang: "en-IN",
    categories: ["finance", "productivity", "business"],
    // press and hold the icon (the app itself sets its own, in the person's language: lib/app-shortcuts)
    shortcuts: [
      { name: "Add spending", url: "/personal?add=expense", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
      { name: "Payment screenshot", url: "/personal/shared", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
      { name: "My Mandal", url: "/start", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
    ],
    // Android: "Share → MandalHisab" for a payment screenshot (public/sw.js answers /share-in)
    share_target: { action: "/share-in", method: "POST", enctype: "multipart/form-data", params: { files: [{ name: "file", accept: ["image/*"] }] } },
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
