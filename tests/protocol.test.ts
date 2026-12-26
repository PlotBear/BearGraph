import expectedMermaid from "./fixtures/mermaid-output.json";
import { expect, test } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import {
  GraphDocument,
  GraphRenderer,
  GraphValidator,
  MermaidExporter,
  DIAGRAM_THEMES,
  getProductionFamilyDefinitions,
  validateBearGraph,
  RendererLifecycle,
  executeGraphCommand,
  createComponentDefinitionRegistry,
  registerProductionFamilyDefinitions,
  MERMAID_EXPORT_FAMILIES,
  renderSharedLayoutToSvg,
  sharedLayoutVectorParts,
  type SharedLayoutSnapshot,
} from "../src";
import basic from "../examples/flowchart/graph.json";
import mind from "../examples/gallery/mindmap-official.json";
import pie from "../examples/gallery/pie-official.json";
import snapshot from "./fixtures/pie.json";
test("validation APIs agree on missing and unexpected field pointers", () => {
  const missing = structuredClone(pie);
  Reflect.deleteProperty(missing.page, "width");
  const cases = [
    [missing, "/page/width"],
    [{ ...pie, source: "unsupported" }, "/source"],
    [{ ...pie, page: { ...pie.page, "a/b~c": 1 } }, "/page/a~1b~0c"],
    [{ ...pie, components: [{ ...pie.components[0], extra: true }] }, "/components/0/extra"],
  ] as const;
  for (const [input, path] of cases) {
    const sdk = GraphValidator.validate(input);
    const domain = validateBearGraph(input);
    expect(sdk.valid).toBe(false);
    expect(domain.valid).toBe(false);
    expect(sdk.issues.map(issue => issue.path)).toContain(path);
    expect(domain.issues.map(issue => issue.jsonPointer)).toContain(path);
  }
});
test("registered families, schema constraints and writing", () => {
  const families = new Set();
  expect(Object.keys(expectedMermaid).sort()).toEqual(
    readdirSync("examples/gallery").sort(),
  );
  for (const f of readdirSync("examples/gallery")) {
    const graph = JSON.parse(readFileSync("examples/gallery/" + f, "utf8"));
    const result = validateBearGraph(graph);
    expect(result.issues, f).toEqual([]);
    for (const theme of DIAGRAM_THEMES)
      expect(
        GraphRenderer.svg(new GraphDocument(graph).setTheme(theme.id).toJSON()),
        f,
      ).toContain("<svg");
    families.add(graph.metadata.diagramType);
    expect(
      getProductionFamilyDefinitions(graph.metadata.diagramType).length,
    ).toBeGreaterThan(0);
    expect(MermaidExporter.export(graph), f).toBe(
      expectedMermaid[f as keyof typeof expectedMermaid],
    );
  }
  expect(families.size).toBe(33);
  const rows = readFileSync("docs/renderer.md", "utf8")
    .split(/\r?\n/)
    .filter((line) => line.startsWith("| ") && line.includes("| Yes |"))
    .map((line) => line.split("|")[1].trim());
  expect(rows).toEqual([...families].sort());
  expect(MERMAID_EXPORT_FAMILIES).toHaveLength(33);
});
test("setters, constraints and atomicity", () => {
  const original = new GraphDocument(mind);
  expect(() => original.set("/format", "graphjson")).toThrow();
  expect(original.get("/format")).toBe("beargraph");
  expect(
    original.set("/theme/tokens/a\x7e1b", 3).get("/theme/tokens/a\x7e1b"),
  ).toBe(3);
  expect(
    original.set("/page/background", "#fff").unset("/page/background").toJSON(),
  ).toEqual(mind);
  expect(() =>
    original.set("/components/0/data/objects/0/shape", "bogus"),
  ).toThrow();
  expect(() =>
    original.set("/components/0/data/objects/1/order", -1),
  ).toThrow();
  expect(() =>
    original.set("/components/0/data/objects/0/collapsed", "false"),
  ).toThrow();
  expect(() => original.set("/components/0/style/fillOpacity", 1.2)).toThrow();
  expect(() =>
    original.set("/components/0/style/objects/new", { strokeWidth: -3 }),
  ).toThrow();
  expect(() =>
    original.setMany([
      { path: "/page/width", value: 8 },
      { path: "/page/height", value: 0 },
    ]),
  ).toThrow();
  expect(() => original.set("/components/-1", null)).toThrow();
  expect(() => original.set("/theme/__proto__/x", 1)).toThrow();
  expect(original.toJSON()).toEqual(mind);
  expect(GraphValidator.validate({ ...mind, format: "invalid" }).valid).toBe(
    false,
  );
});
test("theme changes keep semantic data and update existing paints", () => {
  for (const item of [mind, pie]) {
    const seen = new Set<string>();
    for (const theme of DIAGRAM_THEMES) {
      const next = new GraphDocument(item).setTheme(theme.id);
      seen.add(GraphRenderer.svg(next.toJSON(), item.geometry as any));
      expect(next.toJSON().components).toEqual(item.components);
    }
    expect(seen.size).toBe(9);
  }
});
test("registry command, shared vector parts and SVG", () => {
  const registry = createComponentDefinitionRegistry();
  registerProductionFamilyDefinitions(registry);
  expect(registry.list()).toHaveLength(58);
  const component = pie.components[0];
  const command = {
    type: "setPieValue",
    componentId: component.id,
    objectId: component.data.objects.find((o) => o.type === "slice")!.id,
    value: 123,
  };
  const result = executeGraphCommand(pie, command, {
    actor: "test",
    now: "2026-01-01T00:00:00Z",
    componentRegistry: registry,
  });
  expect(result.changes[0].after).toBe(123);
  expect(MermaidExporter.export(result.document)).toContain("123");
  const layout = snapshot as unknown as SharedLayoutSnapshot;
  const svg = renderSharedLayoutToSvg(layout, {
    parts: sharedLayoutVectorParts(layout),
    mode: "node",
  });
  expect(svg.geometryDiff.equal).toBe(true);
  expect(svg.markup).toContain("Calcium");
});
test("lifecycle cancels stale updates and releases resources once", async () => {
  const life = new RendererLifecycle();
  let released = 0;
  life.trackResource({
    kind: "dom",
    id: "test",
    release() {
      released++;
    },
  });
  const job = life.beginUpdate({
    revision: 1,
    run: () => new Promise(() => {}),
  });
  const pending = life.settle(job);
  const next = life.beginUpdate({ revision: 2, run: () => 2 });
  expect(await pending).toBe("cancelled");
  expect(await life.settle(next)).toBe("applied");
  expect(life.appliedRevision).toBe(2);
  await Promise.all([life.dispose(), life.dispose()]);
  expect(released).toBe(1);
});

test("mindmap shape and style edits render from protocol values", () => {
  const doc = new GraphDocument(mind);
  for (const shape of [
    "default",
    "rect",
    "rounded-rect",
    "cloud",
    "bang",
    "hexagon",
    "circle",
  ]) {
    const next = doc.set("/components/0/data/objects/1/shape", shape);
    expect(GraphRenderer.svg(next.toJSON(), mind.geometry as any)).not.toMatch(
      /NaN|undefined/,
    );
  }
});

test("default Mermaid export ignores the display palette", () => {
  const doc = new GraphDocument(basic).setTheme("ocean");
  expect(MermaidExporter.export(doc.toJSON())).toBe(
    MermaidExporter.export(basic),
  );
  const themed = new GraphDocument(pie).setTheme("forest");
  expect(MermaidExporter.export(themed.toJSON(), { syntax: "universal" })).toBe(
    MermaidExporter.export(themed.toJSON(), {
      syntax: "universal",
      includeDiagramTheme: false,
    }),
  );
});

test("strict readers reject legacy and future formats without mutating input", () => {
  const legacy = { ...mind, format: "graphjson" };
  const before = structuredClone(legacy);
  expect(validateBearGraph(legacy).valid).toBe(false);
  expect(GraphValidator.validate(legacy).valid).toBe(false);
  expect(() => GraphValidator.read(legacy)).toThrow();
  expect(() => new GraphDocument(legacy)).toThrow();
  expect(() => GraphDocument.parse(JSON.stringify(legacy))).toThrow();
  expect(() => GraphDocument.parse("flowchart LR")).toThrow();
  expect(GraphValidator.validate({
    ...mind, metadata: { ...mind.metadata, inputs: [{ format: "graphjson" }] },
  }).valid).toBe(false);
  expect(legacy).toEqual(before);
  for (const schemaVersion of [0, 2, "1", undefined]) {
    for (const doc of [legacy, mind]) {
      const input = { ...doc, schemaVersion };
      expect(GraphValidator.validate(input).valid).toBe(false);
      expect(() => new GraphDocument(input)).toThrow();
    }
  }
});
test("a valid core pie still requires prepared geometry for direct SDK drawing", () => {
  expect(GraphValidator.validate(pie).valid).toBe(true);
  expect(() => GraphRenderer.svg(pie, {})).toThrow("UNSUPPORTED_GRAPH");
  expect(
    GraphRenderer.svg(
      pie,
      pie.geometry as unknown as import("../src").Geometry,
    ),
  ).toContain("Calcium");
});
