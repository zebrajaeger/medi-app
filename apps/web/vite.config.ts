import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg"],
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: "/index.html",
        globPatterns: ["**/*.{js,css,html,ico,png,svg,webmanifest}"],
      },
      devOptions: {
        enabled: false,
      },
      manifest: {
        name: "Medi App",
        short_name: "Medi",
        description: "Private blood pressure tracking app",
        theme_color: "#1f5d5d",
        background_color: "#f5f8f7",
        display: "standalone",
        start_url: "/",
        icons: [
          {
            src: "pwa-192x192.svg",
            sizes: "any",
            type: "image/svg+xml",
          },
          {
            src: "pwa-512x512.svg",
            sizes: "any",
            type: "image/svg+xml",
          },
          {
            src: "pwa-maskable.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
      },
    }),
  ],
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.tsx"],
  },
});
