import type {
  ComponentDefinitionLike,
  ComponentDefinitionRegistryLike,
  SlotDefinitionLike,
} from "../../src/core/domain/graph-json-v1/hierarchy.js";
import type {
  ComponentV1,
  GraphJsonV1,
  JsonObject,
} from "../../src/core/domain/graph-json-v1/types.js";

const definition = (
  kind: string,
  slots: readonly SlotDefinitionLike[] = [],
  semanticFamily: ComponentDefinitionLike["semanticFamily"] = "flowchart",
  editModel: ComponentDefinitionLike["editModel"] = "N",
): ComponentDefinitionLike => ({
  kind,
  version: 1,
  semanticFamily,
  editModel,
  slots,
  portRules: [],
  dataSchema: { id: `${kind}.data`, version: 1, listObjects: () => [] },
});

export const hierarchyDefinitions: readonly ComponentDefinitionLike[] =
  Object.freeze([
    definition("flowchart.subgraph", [
      {
        id: "child",
        accepts: [
          { kind: "flowchart.subgraph" },
          { kind: "flowchart.node" },
          { kind: "mermaid.pie" },
        ],
      },
    ]),
    definition("flowchart.node"),
    definition("mermaid.pie", [], "pie", "D"),
    definition(
      "gantt.chart",
      [{ id: "task-slot", accepts: [{ kind: "gantt.task" }] }],
      "gantt",
      "C",
    ),
    definition("gantt.task", [], "gantt", "C"),
    definition("gantt.other", [], "gantt", "C"),
  ]);

export function component(
  id: string,
  placement: Partial<ComponentV1["placement"]> = {},
  bounds: ComponentV1["bounds"] = { x: 10, y: 20, width: 100, height: 50 },
  kind = "flowchart.node",
): ComponentV1 {
  return {
    id,
    kind,
    semanticFamily: "flowchart",
    semanticKind: kind === "flowchart.subgraph" ? "subgraph" : "node",
    version: 1,
    libraryRef: "core",
    placement: { parentId: null, order: 0, mode: "free", ...placement },
    bounds,
    data: { label: id },
    layout: {},
    style: {},
    ports: [],
  };
}

export function nestedFixture(components: readonly ComponentV1[]): GraphJsonV1 {
  return {
    format: "beargraph",
    schemaVersion: 1,
    id: "hierarchy-fixture",
    page: { width: 1200, height: 800 },
    metadata: { diagramType: "flowchart" },
    libraries: { core: { package: "basic", version: "1.0.0" } },
    theme: { tokens: {}, text: { fontSizePt: 12 } },
    components,
    connections: [],
    assets: [],
  };
}

export function nestedDocument(
  components: readonly ComponentV1[],
): GraphJsonV1 {
  return nestedFixture(components);
}

export function documentWith(
  kind: string,
  parentKind: string,
  slotId: string,
): GraphJsonV1 {
  const parent = {
    ...component(
      "parent",
      { parentId: null, order: 0 },
      { x: 100, y: 200, width: 300, height: 200 },
    ),
    kind: parentKind,
  };
  const child = component(
    "child",
    { parentId: "parent", slotId, order: 0 },
    { x: 10, y: 20, width: 100, height: 50 },
    kind,
  );
  return nestedDocument([parent, child]);
}

export function hierarchyRegistry(): ComponentDefinitionRegistryLike {
  return Object.freeze({
    resolve(lookup: {
      readonly libraryRef: string;
      readonly kind: string;
      readonly version: number;
    }) {
      return hierarchyDefinitions.find(
        (item) => item.kind === lookup.kind && item.version === lookup.version,
      );
    },
  });
}
