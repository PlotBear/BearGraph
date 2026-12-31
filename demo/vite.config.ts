import { defineConfig } from "vite";
export default defineConfig(({ command, mode }) => ({
  ...(mode === "parallel" ? {
    plugins: [{
      name: "parallel-demo-cache",
      config(config) {
        const port = config.server?.port ?? 5196;
        return { cacheDir: "../node_modules/.vite-demo-" + port, server: { port } };
      },
    }],
  } : {}),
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
