import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "browser",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:4190",
    channel: process.env.CI ? "chromium" : "chrome",
  },
  webServer: {
    command:
      "npx vite preview demo --outDir ../site --host 127.0.0.1 --port 4190 --strictPort",
    url: "http://127.0.0.1:4190",
  },
});
