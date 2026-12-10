import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Forward API and image requests to FastAPI during development.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8000",
      "/uploads": "http://127.0.0.1:8000",
    },
  },
});
