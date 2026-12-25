import assert from "node:assert/strict";
import { test } from "vitest";
import type {
  ComponentDefinitionLike,
  ComponentDefinitionRegistryLike,
  SemanticObjectRefLike,
} from "../../src/core/domain/graph-json-v1/hierarchy.js";
import type {
  ComponentV1,
  GraphJsonV1,
  JsonObject,
} from "../../src/core/domain/graph-json-v1/types.js";
import type { MermaidFamilyId } from "../../src/core/domain/mermaid-families.js";
import { validateGraphJsonV1 } from "../../src/core/domain/graph-json-v1/validation.js";

type Family = MermaidFamilyId;

interface DefinitionSpec {
  readonly libraryRef?: string;
  readonly family: Family;
  readonly kind: string;
  readonly version?: number;
  readonly editModel?: "N" | "C" | "D";
}

function definition(spec: DefinitionSpec): ComponentDefinitionLike {
  return {
    kind: spec.kind,
    version: spec.version ?? 1,
    semanticFamily: spec.family,
    editModel: spec.editModel ?? "N",
    slots: [],
    portRules: [
      { id: "in", binding: "component", direction: "in" },
      { id: "out", binding: "component", direction: "out" },
    ],
    dataSchema: {
      id: spec.kind + ".data",
      version: 1,
      listObjects(value: JsonObject) {
        const rows = Array.isArray(value.objects) ? value.objects : [];
        return rows.flatMap((candidate): SemanticObjectRefLike[] => {
          if (
            !candidate ||
            typeof candidate !== "object" ||
            Array.isArray(candidate)
          )
            return [];
          const id = candidate.id;
          const type = candidate.type;
          if (
            typeof id !== "string" ||
            id.length === 0 ||
            typeof type !== "string" ||
            type.length === 0
          )
            return [];
          return [
            { componentId: "", objectId: id, objectType: type, role: type },
          ];
        });
      },
    },
  };
}

const specs: readonly DefinitionSpec[] = [
  { family: "flowchart", kind: "flowchart.node" },
  { family: "flowchart", kind: "flowchart.subgraph" },
  { family: "class", kind: "class.class" },
  { family: "class", kind: "class.note" },
  { family: "requirement", kind: "requirement.requirement" },
  { family: "requirement", kind: "requirement.element" },
  { family: "requirement", kind: "requirement.functional-requirement" },
  { family: "requirement", kind: "requirement.performance-requirement" },
  { family: "c4", kind: "c4.person" },
  { family: "c4", kind: "c4.system" },
  { family: "c4", kind: "c4.system-db" },
  { family: "c4", kind: "c4.enterprise-boundary" },
];

function registryWith(
  extra: readonly DefinitionSpec[] = [],
): ComponentDefinitionRegistryLike {
  const all = [...specs, ...extra];
  return {
    resolve(lookup) {
      const found = all.find(
        (item) =>
          (item.libraryRef ?? "core") === lookup.libraryRef &&
          item.kind === lookup.kind &&
          (item.version ?? 1) === lookup.version,
      );
      return found === undefined ? undefined : definition(found);
    },
  };
}

const registry = registryWith();

function component(
  id: string,
  kind: string,
  family: Family,
  semanticKind: string,
  data: JsonObject,
  parentId: string | null = null,
): ComponentV1 {
  return {
    id,
    kind,
    semanticFamily: family,
    semanticKind,
    version: 1,
    libraryRef: "core",
    placement: { parentId, order: 0, mode: "free" },
    bounds: { x: 0, y: 0, width: 100, height: 100 },
    data,
    layout: {},
    style: {},
    ports: [],
  };
}

function document(
  family: Family,
  components: readonly ComponentV1[],
): GraphJsonV1 {
  return {
    format: "beargraph",
    schemaVersion: 1,
    id: "references-" + family,
    page: { width: 1000, height: 800 },
    metadata: { diagramType: family },
    libraries: { core: { package: "basic", version: "1.0.0" } },
    theme: { tokens: {}, text: { fontSizePt: 12 } },
    components,
    connections: [],
    assets: [],
  };
}

function flowchartNode(
  id: string,
  parentId: string | null = null,
): ComponentV1 {
  return component(
    id,
    "flowchart.node",
    "flowchart",
    "node",
    { label: id, shape: "rect" },
    parentId,
  );
}

function flowchartSubgraph(
  id: string,
  nodeIds: readonly import("../../src/index.js").JsonValue[],
): ComponentV1 {
  return component(id, "flowchart.subgraph", "flowchart", "subgraph", {
    label: id,
    nodeIds,
  });
}

function classComponent(
  id: string,
  kind: "class" | "note",
  data: JsonObject,
): ComponentV1 {
  return component(id, "class." + kind, "class", kind, data);
}

function requirementComponent(
  id: string,
  kind: string,
  data: JsonObject,
): ComponentV1 {
  return component(id, "requirement." + kind, "requirement", kind, data);
}

function c4Component(
  id: string,
  kind: "person" | "system" | "system-db" | "enterprise-boundary",
  data: JsonObject,
): ComponentV1 {
  return component(id, "c4." + kind, "c4", kind, data);
}

function issues(value: GraphJsonV1, injected = registry) {
  return validateGraphJsonV1(value, { registry: injected }).issues;
}

function codes(value: GraphJsonV1, injected = registry): string[] {
  return issues(value, injected).map((issue) => issue.code);
}

function first(value: GraphJsonV1, code: string, injected = registry) {
  const found = issues(value, injected).find((issue) => issue.code === code);
  assert.ok(
    found,
    "expected " + code + ", got " + JSON.stringify(issues(value, injected)),
  );
  return found;
}

test("flowchart subgraph nodeIds resolves legal top-level node siblings", () => {
  const value = document("flowchart", [
    flowchartSubgraph("subgraph", ["node-a", "node-b"]),
    flowchartNode("node-a"),
    flowchartNode("node-b"),
  ]);
  const result = validateGraphJsonV1(value, { registry });
  assert.equal(result.valid, true, JSON.stringify(result.issues));
});

test("flowchart subgraph nodeIds rejects hostile ids before target resolution", () => {
  for (const target of ["__proto__", "constructor", "prototype"]) {
    const value = document("flowchart", [
      flowchartSubgraph("subgraph", [target]),
      flowchartNode(target),
    ]);
    const issue = first(value, "REFERENCE_ID_FORBIDDEN");
    assert.equal(issue.jsonPointer, "/components/0/data/nodeIds/0");
    assert.equal(issue.componentId, "subgraph");
    assert.equal(issue.objectId, undefined);
  }
});

test("flowchart subgraph nodeIds rejects missing, wrong component kind and cross-family targets", () => {
  const missing = document("flowchart", [
    flowchartSubgraph("subgraph", ["missing"]),
  ]);
  const missingIssue = first(missing, "REFERENCE_NOT_FOUND");
  assert.equal(missingIssue.jsonPointer, "/components/0/data/nodeIds/0");
  assert.equal(missingIssue.componentId, "subgraph");
  assert.equal(missingIssue.objectId, undefined);

  const wrongKind = document("flowchart", [
    flowchartSubgraph("source", ["target"]),
    flowchartSubgraph("target", []),
  ]);
  const wrongKindIssue = first(wrongKind, "REFERENCE_TYPE_MISMATCH");
  assert.equal(wrongKindIssue.jsonPointer, "/components/0/data/nodeIds/0");

  const crossFamilyRegistry: ComponentDefinitionRegistryLike = {
    resolve(lookup) {
      if (lookup.kind === "class.class")
        return definition({ family: "class", kind: "class.class" });
      return registry.resolve(lookup);
    },
  };
  const crossFamily = document("flowchart", [
    flowchartSubgraph("source", ["animal"]),
    classComponent("animal", "class", {
      objects: [
        { id: "animal", type: "class", label: "Animal", abstract: false },
      ],
    }),
  ]);
  assert.ok(
    codes(crossFamily, crossFamilyRegistry).includes(
      "REFERENCE_FAMILY_MISMATCH",
    ),
    JSON.stringify(codes(crossFamily, crossFamilyRegistry)),
  );
});

test("flowchart subgraph rejects self, duplicate and descendant placements", () => {
  const self = document("flowchart", [flowchartSubgraph("source", ["source"])]);
  assert.equal(
    first(self, "REFERENCE_SELF_REFERENCE").jsonPointer,
    "/components/0/data/nodeIds/0",
  );

  const duplicate = document("flowchart", [
    flowchartSubgraph("source", ["node-a", "node-a"]),
    flowchartNode("node-a"),
  ]);
  assert.equal(
    first(duplicate, "REFERENCE_DUPLICATE").jsonPointer,
    "/components/0/data/nodeIds/1",
  );

  const descendant = document("flowchart", [
    flowchartSubgraph("source", ["child"]),
    flowchartNode("child", "source"),
  ]);
  assert.equal(
    first(descendant, "REFERENCE_DESCENDANT_NOT_ALLOWED").jsonPointer,
    "/components/0/data/nodeIds/0",
  );
});

test("class note and class member references resolve the exact sibling class component", () => {
  const note = document("class", [
    classComponent("note", "note", {
      classId: "animal",
      text: "Domain entity",
    }),
    classComponent("animal", "class", {
      objects: [
        { id: "animal", type: "class", label: "Animal", abstract: false },
      ],
    }),
  ]);
  assert.equal(
    validateGraphJsonV1(note, { registry }).valid,
    true,
    JSON.stringify(issues(note)),
  );

  const member = document("class", [
    classComponent("animal", "class", {
      objects: [
        { id: "animal", type: "class", label: "Animal", abstract: false },
        {
          id: "age",
          type: "attribute",
          classId: "animal",
          name: "age",
          dataType: "int",
          visibility: "private",
        },
      ],
    }),
  ]);
  const result = validateGraphJsonV1(member, { registry });
  assert.equal(result.valid, true, JSON.stringify(result.issues));
});

test("requirement element references resolve requirement siblings", () => {
  const value = document("requirement", [
    requirementComponent("element", "element", {
      label: "Checkout",
      elementType: "element",
      requirementId: "r1",
    }),
    requirementComponent("r1", "requirement", {
      label: "R1",
      text: "Must work",
      requirementId: "REQ-1",
    }),
  ]);
  const result = validateGraphJsonV1(value, { registry });
  assert.equal(result.valid, true, JSON.stringify(result.issues));
});

test("C4 enterprise boundary systemIds resolve system and system-db siblings", () => {
  const value = document("c4", [
    c4Component("boundary", "enterprise-boundary", {
      title: "Bank",
      systemIds: ["sys", "db"],
    }),
    c4Component("sys", "system", { label: "Core" }),
    c4Component("db", "system-db", { label: "Database" }),
  ]);
  const result = validateGraphJsonV1(value, { registry });
  assert.equal(result.valid, true, JSON.stringify(result.issues));
});

test("reference diagnostics carry exact pointers, component and object identities without mutation", () => {
  const value = document("class", [
    classComponent("animal", "class", {
      objects: [
        { id: "animal", type: "class", label: "Animal", abstract: false },
        {
          id: "age",
          type: "attribute",
          classId: "missing",
          name: "age",
          dataType: "int",
          visibility: "private",
        },
      ],
    }),
  ]);
  const before = structuredClone(value);
  const issue = first(value, "REFERENCE_NOT_FOUND");
  assert.equal(issue.jsonPointer, "/components/0/data/objects/1/classId");
  assert.equal(issue.componentId, "animal");
  assert.equal(issue.objectId, "age");
  assert.deepEqual(value, before);
});

test("internal object target type is validated through registry listObjects", () => {
  const value = document("class", [
    classComponent("source", "class", {
      objects: [
        { id: "source", type: "class", label: "Source", abstract: false },
        {
          id: "member",
          type: "note",
          classId: "note",
          text: "wrong target type",
        },
      ],
    }),
    classComponent("note", "note", { classId: "source", text: "note" }),
  ]);
  assert.ok(
    codes(value).includes("REFERENCE_TYPE_MISMATCH"),
    JSON.stringify(codes(value)),
  );
});

test("refs reject a forged semanticKind when the registry component kind is wrong", () => {
  const forged = component(
    "target",
    "flowchart.subgraph",
    "flowchart",
    "node",
    { label: "forged", nodeIds: [] },
  );
  const value = document("flowchart", [
    flowchartSubgraph("source", ["target"]),
    forged,
  ]);
  const byKind: ComponentDefinitionRegistryLike = {
    resolve(lookup) {
      if (lookup.kind === "flowchart.subgraph")
        return definition({ family: "flowchart", kind: "flowchart.subgraph" });
      return registry.resolve(lookup);
    },
  };
  const resultCodes = codes(value, byKind);
  assert.equal(
    resultCodes.filter((code) => code === "REFERENCE_TYPE_MISMATCH").length,
    1,
    JSON.stringify(resultCodes),
  );

  const direct = validateGraphJsonV1(value, { registry: byKind });
  assert.equal(direct.valid, false);
  assert.ok(
    direct.issues.some(
      (issue) =>
        issue.componentId === "target" &&
        issue.code === "COMPONENT_SEMANTIC_KIND_MISMATCH",
    ),
  );
  assert.ok(
    direct.issues.some(
      (issue) =>
        issue.componentId === "source" &&
        issue.code === "REFERENCE_TYPE_MISMATCH",
    ),
  );
});

test("refs reject a registry definition with mismatched exact identity", () => {
  const mismatched: ComponentDefinitionRegistryLike = {
    resolve(lookup) {
      const found = registry.resolve(lookup);
      return found === undefined
        ? undefined
        : { ...found, version: lookup.version + 1 };
    },
  };
  const value = document("flowchart", [
    flowchartSubgraph("source", ["node-a"]),
    flowchartNode("node-a"),
  ]);
  const result = validateGraphJsonV1(value, { registry: mismatched });
  assert.equal(result.valid, false);
  assert.ok(
    codes(value, mismatched).includes("REFERENCE_TYPE_MISMATCH"),
    JSON.stringify(codes(value, mismatched)),
  );
});

test("ambiguous same-id sibling targets are rejected", () => {
  const value = document("flowchart", [
    flowchartSubgraph("source", ["same"]),
    flowchartNode("same"),
    flowchartNode("same", "container"),
    flowchartSubgraph("container", []),
  ]);
  const result = validateGraphJsonV1(value, { registry });
  assert.equal(result.valid, false);
  const relevant = issues(value).filter(
    (issue) => issue.jsonPointer === "/components/0/data/nodeIds/0",
  );
  assert.ok(
    relevant.some((issue) => issue.code === "REFERENCE_AMBIGUOUS"),
    JSON.stringify(relevant),
  );
});

test("many references reject duplicates but one references do not", () => {
  const many = document("c4", [
    c4Component("boundary", "enterprise-boundary", {
      title: "Bank",
      systemIds: ["sys", "sys"],
    }),
    c4Component("sys", "system", { label: "Core" }),
  ]);
  assert.equal(
    first(many, "REFERENCE_DUPLICATE").jsonPointer,
    "/components/0/data/systemIds/1",
  );

  const one = document("class", [
    classComponent("note-a", "note", { classId: "animal", text: "A" }),
    classComponent("note-b", "note", { classId: "animal", text: "B" }),
    classComponent("animal", "class", {
      objects: [
        { id: "animal", type: "class", label: "Animal", abstract: false },
      ],
    }),
  ]);
  assert.equal(
    validateGraphJsonV1(one, { registry }).valid,
    true,
    JSON.stringify(issues(one)),
  );
});

test("sibling reference resolver does not run when the family contract has already failed", () => {
  const value = document("flowchart", [
    flowchartSubgraph("source", ["missing"]),
    flowchartNode("foreign", null),
  ]);
  const components = [...value.components];
  components[1] = component("foreign", "class.note", "class", "note", {
    classId: "source",
    text: "foreign",
  });
  const resultCodes = codes({ ...value, components });
  assert.ok(resultCodes.includes("COMPONENT_SEMANTIC_FAMILY_MISMATCH"));
  assert.equal(resultCodes.includes("REFERENCE_FAMILY_MISMATCH"), false);
});
