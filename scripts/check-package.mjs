import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  realpathSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { build } from "vite";

const root = mkdtempSync(join(tmpdir(), "beargraph-consumer-"));
const npm = (cwd, ...args) =>
  execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
    cwd,
    encoding: "utf8",
  });
const write = (name, data) => writeFileSync(join(root, name), data);
const read = (name) => readFileSync(name, "utf8").replaceAll("\r", "");
const run = (...args) =>
  execFileSync(process.execPath, args, { cwd: root, stdio: "inherit" });
let browser;
try {
  const [pack] = JSON.parse(
    npm(process.cwd(), "pack", "--json", "--pack-destination", root),
  );
  const files = pack.files.map((f) => f.path);
  for (const name of [
    "LICENSE",
    "NOTICE.md",
    "package.json",
    "dist/index.js",
    "dist/index.d.ts",
    "dist/spec/schema.json",
  ])
    assert(files.includes(name), name);
  for (const name of files)
    assert(
      /^(dist\/(?:index|(?:spec|core|validator|sdk|renderer|exporters)\/.+)\.(js|d\.ts|json)|README\.md|LICENSE|NOTICE\.md|package\.json)$/.test(
        name,
      ),
      name,
    );
  write("package.json", JSON.stringify({ private: true, type: "module" }));
  npm(
    root,
    "install",
    "--ignore-scripts",
    "--no-fund",
    "--no-audit",
    join(root, pack.filename),
  );
  const installed = join(root, "node_modules", "@plotbear-labs", "beargraph");
  assert.equal(
    realpathSync(installed),
    realpathSync(root) + installed.slice(root.length),
  );
  for (const file of ["NOTICE.md", "LICENSE"])
    assert.equal(read(join(installed, file)), read(file));
  assert.deepEqual(
    JSON.parse(read(join(installed, "dist/spec/schema.json"))),
    JSON.parse(read("src/spec/schema.json")),
  );
  const manifest = JSON.parse(read(join(installed, "package.json")));
  for (const name of Object.keys(manifest.dependencies))
    assert(!/mermaid/i.test(name), name);
  for (const file of files.filter((f) => f.startsWith("dist/")))
    assert.doesNotMatch(
      read(join(installed, file)),
      /mermaid\.parse\s*\(|from\s+["'](?:@mermaid-js\/|mermaid["'])/i,
      file,
    );
  const sample = read("docs/getting-started.md")
    .split("```js\n")[1]
    .split("```")[0];
  const checks = `
import schema from '@plotbear-labs/beargraph/schema' with { type: 'json' }
import { MermaidExporter, GraphValidator, createCanvas, renderToSvg } from '@plotbear-labs/beargraph'
import type { Graph, CanvasOptions, Geometry, BearGraphV1, RenderToSvgOptions } from '@plotbear-labs/beargraph'
const graph: Graph = doc.toJSON()
const renderHost: (graph: BearGraphV1, options: RenderToSvgOptions) => Promise<string> = renderToSvg
const geometry: Geometry = {}
if (schema.properties.format.const !== 'beargraph' || !GraphValidator.validate(graph).valid ||
    !svg.includes('Hello BearGraph') || !MermaidExporter.export(graph).includes('Hello BearGraph')) throw Error('Node contract')
if (typeof document !== 'undefined') {
  const options: CanvasOptions = { container: document.body }
  const surface = createCanvas(options)
  await surface.load(graph, geometry)
  await surface.setTheme('forest')
  if (!document.querySelector('svg') || !surface.svg().includes('Hello BearGraph')) throw Error('SVG')
  await surface.redraw({ backend:'canvas' })
  if (!document.querySelector('canvas') || (await surface.png()).type !== 'image/png') throw Error('Canvas')
  await surface.dispose()
  if (surface.state !== 'disposed') throw Error('Disposal')
  document.title = 'BearGraph passed'
}
`;
  write("app.mts", sample.replace("console.log(svg)", "") + checks);
  run(
    resolve("node_modules/typescript/bin/tsc"),
    "--strict",
    "--module",
    "NodeNext",
    "--target",
    "ES2022",
    "--resolveJsonModule",
    "app.mts",
  );
  run("--disallow-code-generation-from-strings", "app.mjs");
  const result = await build({
    root,
    configFile: false,
    logLevel: "error",
    build: {
      write: false,
      target: "esnext",
      lib: { entry: join(root, "app.mjs"), formats: ["es"] },
    },
  });
  const { output } = Array.isArray(result) ? result[0] : result;
  const entry = output.find((chunk) => chunk.isEntry);
  assert(entry && !entry.imports.length);
  browser = await chromium.launch({
    channel: process.env.CI ? "chromium" : "chrome",
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addScriptTag({ type: "module", content: entry.code });
  await page
    .waitForFunction(() => document.title === "BearGraph passed", null, {
      timeout: 10000,
    })
    .catch((e) => {
      throw Error(errors.join("\n") || e.message);
    });
  assert.deepEqual(errors, []);
  console.log(
    pack.name,
    pack.version,
    files.length,
    "files. Isolated Node, types, schema and browser passed.",
  );
} finally {
  await browser?.close();
  rmSync(root, { recursive: true, force: true });
}
