import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  // Dev only: /backend/* is forwarded to the local backend, the same path the production proxy uses. With
  // VITE_API_URL=/backend/api/v1 the app works from localhost, any LAN IP (phone, another laptop) or the domain,
  // and the browser never makes a cross-origin call - so no CORS list or hard-coded IP to keep up to date.
  // Vite is always launched from the project root in development and deployment.
  // Keeping the env root relative avoids requiring Node type declarations just for
  // `process.cwd()` in the config typecheck.
  const backend = loadEnv(mode, ".", "").DEV_BACKEND_URL || "http://localhost:5000";
  return {
    plugins: [react()],
    server: {
      host: "0.0.0.0",
      port: 5173,
      allowedHosts: ["tradebuddy.techrabbit.io", "192.168.1.180"],
      proxy: {
        "/backend": {
          target: backend,
          changeOrigin: true,
          ws: true,
          rewrite: (path) => path.replace(/^\/backend/, ""),
        },
      },
    },
    // Production: `npm run build` then `npm run preview` serves the built bundle on the same port the dev server used,
    // so the proxy in front needs no change. The dev server compiles every module on request and watches files - far
    // too heavy for the shared VPS, and open tabs could keep running old code.
    preview: {
      host: "0.0.0.0",
      port: 5173,
      strictPort: true,
      allowedHosts: ["tradebuddy.techrabbit.io", "192.168.1.180"],
    },
  };
});
