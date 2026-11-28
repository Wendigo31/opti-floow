/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  // En production, les console.log/info/debug sont retirés : ils affichaient des données
  // (clients, adresses, conducteurs) dans les outils du navigateur. Les erreurs restent.
  esbuild: mode === "production" ? { pure: ["console.log", "console.info", "console.debug"] } : undefined,
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    // Important: disable PWA service worker for Tauri builds to prevent stale cached UI in the desktop app
    mode !== "tauri" &&
      VitePWA({
        // Le service worker gardait en cache une ancienne version affichée quelques secondes
        // (ou durablement) au lancement : il se désinstalle désormais de lui-même chez tout le
        // monde. L'application reste installable (manifeste conservé).
        selfDestroying: true,
        registerType: "autoUpdate",
        includeAssets: ["favicon.ico", "pwa-192x192.png", "pwa-512x512.png"],
        manifest: {
          name: "OptiFlow",
          short_name: "OptiFlow",
          description:
            "Application professionnelle de pilotage de rentabilité pour les entreprises de transport routier",
          theme_color: "#0f172a",
          background_color: "#0f172a",
          display: "standalone",
          orientation: "portrait",
          scope: "/",
          start_url: "/",
          icons: [
            {
              src: "pwa-192x192.png",
              sizes: "192x192",
              type: "image/png",
            },
            {
              src: "pwa-512x512.png",
              sizes: "512x512",
              type: "image/png",
            },
            {
              src: "pwa-512x512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "maskable",
            },
          ],
        },
        workbox: {
          globPatterns: ["**/*.{js,css,html,ico,png,svg,woff,woff2}"],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: "CacheFirst",
              options: {
                cacheName: "google-fonts-cache",
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
      }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      external: [
        "@tauri-apps/plugin-notification",
        "@tauri-apps/plugin-store",
        "@tauri-apps/plugin-dialog",
        "@tauri-apps/plugin-fs",
        "@tauri-apps/plugin-os",
        "@tauri-apps/plugin-shell",
        "@tauri-apps/plugin-updater",
        "@tauri-apps/plugin-process",
        "@tauri-apps/api",
      ],
      output: {
        // Socle (React, navigation, Supabase, requêtes) dans des fichiers à part : il ne change
        // presque jamais, le navigateur le garde en cache et ne retélécharge que le code modifié
        // après chaque publication.
        manualChunks(id: string) {
          if (!id.includes("node_modules")) return undefined;
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@remix-run)[\\/]/.test(id)) return "socle-react";
          if (id.includes("@supabase")) return "socle-supabase";
          if (id.includes("@tanstack")) return "socle-requetes";
          return undefined;
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{js,ts,jsx,tsx}'],
    coverage: {
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules/', 'src/test/'],
    },
  },
}));
