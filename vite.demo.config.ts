// Simulation navigateur d'une société vide (jamais publiée) :
//   npx vite build --config vite.demo.config.ts && npx vite preview --config vite.demo.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [
    react(),
    {
      // Simulation seulement : la route de départ vient de l'URL (?route=/dashboard)
      name: "demo-initial-route",
      enforce: "pre",
      transform(code, id) {
        if (!id.split("?")[0].endsWith("src/App.tsx")) return null;
        return code.replace("    '/';\n\n  return (", "    (() => { const r = new URLSearchParams(search).get('route'); return r && r.startsWith('/') && !r.startsWith('//') && r.charAt(1) !== String.fromCharCode(92) ? r : '/'; })();\n\n  return (");
      },
    },
    {
      // Remplace les vrais modules (licence, base) quel que soit le chemin d'import (relatif ou @/).
      name: "demo-swap",
      enforce: "pre",
      async resolveId(source, importer, options) {
        if (!importer || importer.includes("/src/demo/") || source.includes(".real")) return null;
        const r = await this.resolve(source, importer, { ...options, skipSelf: true });
        if (!r) return null;
        const f = r.id.split("?")[0];
        const map: Record<string, string> = {
          [path.resolve(__dirname, "src/hooks/useLicense.ts")]: "src/demo/demoUseLicense.ts",
          [path.resolve(__dirname, "src/context/LicenseContext.tsx")]: "src/demo/demoLicenseContext.tsx",
          [path.resolve(__dirname, "src/integrations/supabase/client.ts")]: "src/demo/demoClient.ts",
        };
        return map[f] ? path.resolve(__dirname, map[f]) : null;
      },
    },
  ],
  build: { outDir: "dist-demo", minify: false },
  resolve: {
    alias: [
      { find: /^@\/integrations\/supabase\/client$/, replacement: path.resolve(__dirname, "src/demo/demoClient.ts") },
      { find: /^@\/hooks\/useLicense\.real$/, replacement: path.resolve(__dirname, "src/hooks/useLicense.ts") },
      { find: /^@\/hooks\/useLicense$/, replacement: path.resolve(__dirname, "src/demo/demoUseLicense.ts") },
      { find: /^@\/context\/LicenseContext$/, replacement: path.resolve(__dirname, "src/demo/demoLicenseContext.tsx") },
      { find: "@", replacement: path.resolve(__dirname, "./src") },
    ],
  },
});
