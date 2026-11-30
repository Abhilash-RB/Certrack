import { VitePWA } from "vite-plugin-pwa";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "CERTRACK_");
  return {
    server: {
      proxy: env.CERTRACK_DEV_PROXY
        ? {
            "/api": {
              target: env.CERTRACK_DEV_PROXY,
              changeOrigin: false,
              configure(proxy) {
                proxy.on("error", (_err, _req, res) => {
                  if ("writeHead" in res && !res.headersSent) {
                    res.writeHead(502, {
                      "Content-Type": "application/json",
                      "X-CerTrack-Transport": "offline",
                    });
                    res.end(JSON.stringify({ error: "Local API unreachable" }));
                  }
                });
              },
            },
          }
        : undefined,
    },
    plugins: [
      react(),
      VitePWA({
        registerType: "autoUpdate",
        manifest: {
          name: "CerTrack · Certificates HQ",
          short_name: "CerTrack",
          start_url: "/",
          display: "standalone",
          background_color: "#002b42",
          theme_color: "#002b42",
          icons: [192, 512].map((n) => ({
            src: "/icon-" + n + ".png",
            sizes: n + "x" + n,
            type: "image/png",
          })),
        },
        workbox: {
          navigateFallback: "/index.html",
          globPatterns: ["**/*.{js,css,html,png}"],
          navigateFallbackDenylist: [/^\/api\//],
        },
      }),
    ],
  };
});
