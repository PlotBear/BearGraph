import { defineConfig } from "vite";
export default defineConfig(({ command }) => ({
  resolve: {
    alias:
      command === "serve"
        ? {
            "@plotbear-labs/beargraph": new URL(
              "../src/index.ts",
              import.meta.url,
            ).pathname.replace(/^\/(?=[A-Z]:)/, ""),
          }
        : {},
  },
  server: { fs: { allow: [".."] } },
}));
