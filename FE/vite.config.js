import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The API is called directly (absolute URL from VITE_API_BASE_URL), so no dev
// proxy is needed. CE2's CLIENT_URL must include this origin, e.g.
//   CLIENT_URL=http://localhost:8080,http://localhost:5173
export default defineConfig({
  plugins: [react()],
  base: "/MediSync2/",
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
  },
});
