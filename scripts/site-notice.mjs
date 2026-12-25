import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
mkdirSync("demo/public", { recursive: true });
writeFileSync(
  "demo/public/NOTICE.txt",
  ["LICENSE", "NOTICE.md"].map((p) => readFileSync(p, "utf8")).join("\n"),
);

writeFileSync(
  "demo/public/beargraph-v1.schema.json",
  readFileSync("src/spec/schema.json"),
);
