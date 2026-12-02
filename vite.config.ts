import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Vite configuration for LumenChat development and production builds.
 *
 * Proxies `/api` and `/health` requests to the local FastAPI backend so
 * browser requests use same-origin relative URLs without CORS mismatches.
 */
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true,
      },
      "/health": {
        target: "http://localhost:8000",
        changeOrigin: true,
      },
    },
  },
});
