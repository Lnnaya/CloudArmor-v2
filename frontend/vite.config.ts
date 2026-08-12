import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig(() => ({
  server: {
    host: "::",
    port: 5173,
    proxy: {
      // Local development helper: run api-gateway on localhost:8081
      // then the React dev server can call the same relative /api URLs
      // used by nginx in Docker/Kubernetes.
      "/api": "http://localhost:8081",
    },
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
