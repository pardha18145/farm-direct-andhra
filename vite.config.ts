import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Served from the root of the custom domain farm.vertonow.in
// (public/CNAME), so base stays "/".
export default defineConfig({
  base: "/",
  plugins: [react(), tailwindcss()],
});
