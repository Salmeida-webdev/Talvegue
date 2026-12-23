import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist-netlify",
    emptyOutDir: true,
    target: "es2022",
    chunkSizeWarningLimit: 900
  }
});
