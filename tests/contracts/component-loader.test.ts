import { inferMermaidSemanticKindFromComponentKind } from "../../src/core/domain/semantic-identity.js";
import { semanticKindRoleForFamily } from "../../src/core/domain/semantic-kind-roles.js";

import assert from "node:assert/strict";
import { test } from "vitest";
import {
  MERMAID_FAMILY_IDS,
  type ComponentDefinition,
  type ComponentDefinitionRegistry,
  type MermaidFamilyId,
} from "../../src/core/components/types.js";
import {
  createComponentDefinitionRegistry,
  getProductionFamilyDefinitions,
} from "../../src/index.js";
import {
  validateGraphJsonV1,
  type GraphJsonV1,
  type JsonObject,
} from "../../src/index.js";
import {
  COMPONENT_LOADER_VERSION,
  ComponentLoaderError,
  createRendererComponentResolver,
  diagnoseRendererComponent,
  resolveRendererComponent,
} from "../../src/core/render/component-loader.js";

function definition(
  kind: string,
  semanticFamily: MermaidFamilyId,
  version = 1,
): ComponentDefinition<JsonObject> {
  const semanticKind = inferMermaidSemanticKindFromComponentKind(
    semanticFamily,
    kind,
  );
  if (semanticKind === undefined)
    throw new Error(`invalid test component kind: ${semanticFamily}/${kind}`);
  const role = semanticKindRoleForFamily(semanticFamily, semanticKind);
  if (role === undefined)
    throw new Error(
      `missing test semantic role: ${semanticFamily}/${semanticKind}`,
    );
  return Object.freeze({
    kind,
    version,
    semanticFamily,
    editModel: role === "semantic-root" ? "D" : "N",
    allowedKinds: [{ kind: semanticKind, role }],
    libraryGroup: Object.freeze({ id: "advanced", label: "高级组件" }),
    dataSchema: Object.freeze({
      id: `${kind}.data`,
      version,
      validate(value: unknown) {
        return value && typeof value === "object" && !Array.isArray(value)
          ? {
              valid: true as const,
              value: value as JsonObject,
              issues: [] as const,
            }
          : {
              valid: false as const,
              issues: [
                {
                  code: "OBJECT_REQUIRED",
                  severity: "error" as const,
                  message: "object required",
                  jsonPointer: "/",
                },
              ],
            };
      },
    }),
    slots: [],
    portRules: [],
    editor: Object.freeze({ id: `${kind}.editor`, kind: "form" }),
    layoutId: kind,
    commands: [],
    exportPolicy: Object.freeze({
      preferred: "G",
      candidates: ["G", "S"] as const,
    }),
  });
}

function seededRegistry(): ComponentDefinitionRegistry {
  const registry = createComponentDefinitionRegistry();
  for (const [index, family] of MERMAID_FAMILY_IDS.entries()) {
    registry.register(definition(`mermaid.${family}`, family), {
      libraryRef: "core",
    });
  }
  return registry;
}

function documentWith(
  kind: string,
  version = 1,
  libraryRef = "core",
): GraphJsonV1 {
  return {
    format: "beargraph",
    schemaVersion: 1,
    id: "loader-doc",
    page: { width: 400, height: 300 },
    metadata: { diagramType: "flowchart" },
    libraries: { core: { package: "basic", version: "1.0.0" } },
    theme: { tokens: {}, text: { fontSizePt: 12 } },
    components: [
      {
        id: "c1",
        kind,
        version,
        libraryRef,
        semanticFamily: "flowchart",
        semanticKind: "node",
        placement: { parentId: null, order: 0, mode: "free" },
        bounds: { x: 0, y: 0, width: 100, height: 50 },
        data: {},
        layout: {},
        style: {},
        ports: [],
      },
    ],
    connections: [],
    assets: [],
  };
}

function issueCodes(action: () => unknown): string[] {
  try {
    action();
  } catch (error) {
    assert.ok(error instanceof ComponentLoaderError);
    return error.issues.map((issue) => issue.code);
  }
  assert.fail("expected ComponentLoaderError");
}

test("component loader version is exported and exact resolution never falls back", () => {
  assert.equal(COMPONENT_LOADER_VERSION, 1);
  const registry = seededRegistry();
  const exact = resolveRendererComponent("mermaid.pie", 1, "core", registry);
  assert.equal(exact.kind, "mermaid.pie");
  assert.deepEqual(
    issueCodes(() =>
      resolveRendererComponent("mermaid.pie", 2, "core", registry),
    ),
    ["UNKNOWN_COMPONENT_VERSION"],
  );
  assert.deepEqual(
    issueCodes(() => resolveRendererComponent("missing", 1, "core", registry)),
    ["UNKNOWN_COMPONENT_KIND"],
  );
  assert.deepEqual(
    issueCodes(() =>
      resolveRendererComponent("mermaid.pie", 1, "missing", registry),
    ),
    ["UNKNOWN_LIBRARY_REF"],
  );
  assert.deepEqual(
    issueCodes(() => resolveRendererComponent("mermaid.pie", 1, "", registry)),
    ["INVALID_COMPONENT_LOOKUP"],
  );
  assert.deepEqual(
    issueCodes(() =>
      resolveRendererComponent("mermaid.pie", 0, "core", registry),
    ),
    ["INVALID_COMPONENT_LOOKUP"],
  );
});

test("resolver delegates exact lookup, returns undefined for well-formed misses, and is immutable", () => {
  const registry = seededRegistry();
  const calls: unknown[] = [];
  const resolver = createRendererComponentResolver(
    Object.freeze({
      ...registry,
      resolve<TData extends JsonObject>(
        lookup: import("../../src/index.js").ComponentLookup,
      ) {
        calls.push({ ...lookup });
        return registry.resolve<TData>(lookup);
      },
    }),
  );
  assert.equal(
    resolver.resolve({
      kind: "mermaid.flowchart",
      version: 1,
      libraryRef: "core",
    })?.kind,
    "mermaid.flowchart",
  );
  assert.equal(
    resolver.resolve({
      kind: "mermaid.flowchart",
      version: 1,
      libraryRef: "missing",
    }),
    undefined,
  );
  assert.equal(Object.isFrozen(resolver), true);
  assert.equal(calls.length, 2);
});

test("resolver preserves the renderer protocol shape and does not add fallback", () => {
  const resolver = createRendererComponentResolver(seededRegistry());
  assert.equal(typeof resolver.resolve, "function");
  assert.equal(
    resolver.resolve({ kind: "unknown", version: 1, libraryRef: "core" }),
    undefined,
  );
  assert.equal(
    resolver.resolve({ kind: "mermaid.pie", version: 1, libraryRef: "core" })
      ?.version,
    1,
  );
});

test("loader rejects invalid registry shapes and invalid lookup values explicitly", () => {
  assert.throws(
    () =>
      createRendererComponentResolver({
        resolve: 1,
      } as unknown as ComponentDefinitionRegistry),
    /INVALID_COMPONENT_REGISTRY/,
  );
  assert.throws(
    () =>
      createRendererComponentResolver(
        null as unknown as ComponentDefinitionRegistry,
      ),
    /INVALID_COMPONENT_REGISTRY/,
  );
  const strict = createRendererComponentResolver(seededRegistry());
  assert.throws(
    () => strict.resolve({ kind: "", version: 1, libraryRef: "core" }),
    /INVALID_COMPONENT_LOOKUP/,
  );
  assert.throws(
    () =>
      strict.resolve({ kind: "x", version: Number.NaN, libraryRef: "core" }),
    /INVALID_COMPONENT_LOOKUP/,
  );
});

test("all official 33 families resolve without ambiguity and collision", () => {
  const registry = seededRegistry();
  const resolver = createRendererComponentResolver(registry);
  const resolved = MERMAID_FAMILY_IDS.map((family) =>
    resolver.resolve({
      kind: `mermaid.${family}`,
      version: 1,
      libraryRef: "core",
    }),
  );
  assert.equal(MERMAID_FAMILY_IDS.length, 33);
  assert.equal(resolved.filter((item) => item !== undefined).length, 33);
  assert.deepEqual(
    resolved.map((item) => item?.semanticFamily),
    [...MERMAID_FAMILY_IDS],
  );
  assert.equal(
    new Set(
      resolved
        .filter((item) => item !== undefined)
        .map((item) => `${item.kind}@${item.version}`),
    ).size,
    33,
  );
});

test("diagnostics classify unknown kind and version without falling back to another version", () => {
  const registry = seededRegistry();
  const kindIssues = diagnoseRendererComponent(
    { kind: "missing", version: 1, libraryRef: "core" },
    registry,
  );
  const versionIssues = diagnoseRendererComponent(
    { kind: "mermaid.pie", version: 2, libraryRef: "core" },
    registry,
  );
  assert.deepEqual(
    kindIssues.map((issue) => issue.code),
    ["UNKNOWN_COMPONENT_KIND"],
  );
  assert.deepEqual(
    versionIssues.map((issue) => issue.code),
    ["UNKNOWN_COMPONENT_VERSION"],
  );
  assert.equal(versionIssues[0]?.jsonPointer, "/components/0/version");
  assert.equal(Object.isFrozen(versionIssues), true);
  assert.equal(Object.isFrozen(versionIssues[0]), true);
});

test("document validation rejects unknown definitions before renderer layout", () => {
  const registry = seededRegistry();
  registry.register(getProductionFamilyDefinitions("flowchart")[0]!, {
    libraryRef: "core",
  });
  const unknownKind = validateGraphJsonV1(documentWith("flow.report"), {
    registry,
  });
  const unknownVersion = validateGraphJsonV1(
    documentWith("flowchart.node", 2),
    { registry },
  );
  const unknownLibrary = validateGraphJsonV1(
    documentWith("flowchart.node", 1, "other"),
    { registry },
  );
  assert.equal(unknownKind.valid, false);
  assert.equal(unknownVersion.valid, false);
  assert.equal(unknownLibrary.valid, false);
  assert.ok(
    unknownKind.issues.some((issue) => issue.code === "COMPONENT_KIND_INVALID"),
  );
  assert.ok(
    unknownVersion.issues.some(
      (issue) => issue.code === "COMPONENT_DEFINITION_NOT_FOUND",
    ),
  );
  assert.ok(
    unknownLibrary.issues.some((issue) => issue.code === "UNKNOWN_LIBRARY"),
  );
});

test("ComponentLoaderError preserves every structured diagnostic and never returns a partial definition", () => {
  const issues = diagnoseRendererComponent(
    { kind: "missing", version: 1, libraryRef: "core" },
    seededRegistry(),
  );
  for (const issue of issues) {
    assert.equal(Object.isFrozen(issue), true);
    assert.equal(issue.severity, "error");
    assert.equal(typeof issue.jsonPointer, "string");
  }
  const error = new ComponentLoaderError(issues);
  assert.equal(error.name, "ComponentLoaderError");
  assert.equal(error.code, issues[0]?.code);
  assert.deepEqual(error.issues, issues);
});
