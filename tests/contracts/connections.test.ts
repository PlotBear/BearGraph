import { mutableCopy, type Mutable } from "./mutable.js";
import type {
  ComponentDefinitionRegistryLike,
  ComponentLookupLike,
} from "../../src/core/domain/graph-json-v1/hierarchy.js";
import assert from "node:assert/strict";
import { test } from "vitest";
import type { JsonObject } from "../../src/core/domain/graph-json-v1/types.js";
import {
  nearestCommonAncestor,
  validateConnections,
} from "../../src/core/domain/graph-json-v1/connections.js";
import { createDomainTestSupport } from "./test-support.js";
import { validateGraphJsonV1 } from "../../src/core/domain/graph-json-v1/validation.js";
import type {
  ComponentV1,
  GraphJsonV1,
} from "../../src/core/domain/graph-json-v1/types.js";

function definition(
  kind: string,
  options: {
    readonly slots?: readonly {
      readonly id: string;
      readonly accepts: readonly {
        readonly kind: string;
        readonly version?: number;
        readonly libraryRef?: string;
      }[];
    }[];
    readonly portRules?: readonly {
      readonly id: string;
      readonly binding: "component" | "object";
      readonly objectType?: string;
      readonly role?: string;
      readonly direction: "in" | "out" | "bidirectional";
      readonly connectionKinds?: readonly string[];
    }[];
    readonly objects?: readonly {
      readonly objectId: string;
      readonly objectType: string;
      readonly role: string;
    }[];
  } = {},
) {
  return {
    kind,
    version: 1,
    semanticFamily: "flowchart" as const,
    editModel: "N" as const,
    slots: options.slots ?? [],
    portRules: options.portRules ?? [],
    dataSchema: {
      id: `${kind}.data`,
      version: 1,
      validate(value: unknown) {
        return {
          valid: true as const,
          value: value as JsonObject,
          issues: [] as const,
        };
      },
      listObjects(value: JsonObject) {
        const items = Array.isArray(value.items)
          ? (value.items as readonly JsonObject[])
          : [];
        return (options.objects ?? [])
          .map((object) => ({
            componentId: "",
            objectId: object.objectId,
            objectType: object.objectType,
            role: object.role,
          }))
          .map((object) =>
            items.length === 0 ||
            items.some((item) => item.id === object.objectId)
              ? object
              : undefined,
          )
          .filter(
            (object): object is NonNullable<typeof object> =>
              object !== undefined,
          );
      },
    },
  };
}

const definitions = [
  definition("flowchart.subgraph", {
    slots: [
      {
        id: "child",
        accepts: [{ kind: "flowchart.node" }, { kind: "flowchart.subgraph" }],
      },
    ],
  }),
  definition("flowchart.node", {
    portRules: [
      {
        id: "out",
        binding: "component",
        direction: "out",
        connectionKinds: ["connection.flow"],
      },
      {
        id: "in",
        binding: "component",
        direction: "in",
        connectionKinds: ["connection.flow"],
      },
      {
        id: "slice-out",
        binding: "object",
        objectType: "report.item",
        role: "slice",
        direction: "out",
        connectionKinds: ["connection.flow"],
      },
    ],
    objects: [
      { objectId: "travel", objectType: "report.item", role: "slice" },
      { objectId: "equipment", objectType: "report.item", role: "slice" },
    ],
  }),
];

const registry: ComponentDefinitionRegistryLike = Object.freeze({
  resolve(lookup: ComponentLookupLike) {
    return definitions.find(
      (item) => item.kind === lookup.kind && item.version === lookup.version,
    );
  },
});

function flowchartDocument(): Mutable<GraphJsonV1> {
  const doc = mutableCopy(createDomainTestSupport().VALID_FLOWCHART);
  const container: Mutable<ComponentV1> = {
    id: "flow-1",
    kind: "flowchart.subgraph",
    semanticFamily: "flowchart",
    semanticKind: "subgraph",
    version: 1,
    libraryRef: "core",
    placement: { parentId: null, order: 0, mode: "free" },
    bounds: { x: 40, y: 60, width: 980, height: 520 },
    data: {},
    layout: {},
    style: {},
    ports: [],
  };
  for (const [index, component] of doc.components.entries()) {
    Object.assign(component.placement, {
      parentId: "flow-1",
      slotId: "child",
      order: index,
    });
  }
  doc.components[0]!.ports = [
    {
      id: "out",
      bind: { scope: "component" },
      position: { side: "right", offset: 0.5 },
    },
  ];
  doc.components[1]!.ports = [
    {
      id: "in",
      bind: { scope: "component" },
      position: { side: "left", offset: 0.5 },
    },
  ];
  const report: Mutable<ComponentV1> = {
    id: "report-1",
    kind: "flowchart.node",
    semanticFamily: "flowchart",
    semanticKind: "node",
    version: 1,
    libraryRef: "core",
    placement: { parentId: "flow-1", slotId: "child", order: 2, mode: "free" },
    bounds: { x: 720, y: 120, width: 220, height: 160 },
    data: { items: [{ id: "travel" }, { id: "equipment" }] },
    layout: {},
    style: {},
    ports: [
      {
        id: "in",
        bind: { scope: "component" },
        position: { side: "left", offset: 0.5 },
      },
    ],
  };
  doc.components.push(report);
  doc.components.splice(2, 1);
  doc.connections[0] = {
    ...doc.connections[0]!,
    ownerId: "flow-1",
    source: { componentId: "step-1", portId: "out" },
    target: { componentId: "report-1", portId: "in" },
  };
  doc.components.unshift(container);
  doc.components[1]!.placement.parentId = "flow-1";
  doc.components[2]!.placement.parentId = "flow-1";
  doc.components[3]!.placement.parentId = "flow-1";
  return doc;
}

function addReport(doc: GraphJsonV1): ComponentV1 {
  const report: Mutable<ComponentV1> = {
    id: "report-2",
    kind: "flowchart.node",
    semanticFamily: "flowchart",
    semanticKind: "node",
    version: 1,
    libraryRef: "core",
    placement: { parentId: "flow-1", slotId: "child", order: 3, mode: "free" },
    bounds: { x: 720, y: 120, width: 120, height: 60 },
    data: { label: "生成报告" },
    layout: {},
    style: {},
    ports: [
      {
        id: "in",
        bind: { scope: "component" },
        position: { side: "left", offset: 0.5 },
      },
    ],
  };
  (doc.components as ComponentV1[]).push(report);
  return report;
}

function codes(doc: GraphJsonV1): string[] {
  return validateConnections(doc, registry).map((issue) => issue.code);
}

test("valid single-family nested connection resolves exact ports and the nearest common ancestor", () => {
  const doc = flowchartDocument();
  assert.deepEqual(validateConnections(doc, registry), []);
  assert.equal(nearestCommonAncestor(doc, "step-1", "report-1"), "flow-1");
});

test("object-bound ports require a matching declared object and endpoint objectId", () => {
  const doc = flowchartDocument();
  const report = doc.components.find(
    (component) => component.id === "report-1",
  )!;
  (report.ports as (typeof report.ports)[number][]).push({
    id: "slice-out",
    ruleId: "slice-out",
    bind: { scope: "object", objectId: "travel", role: "slice" },
    position: { side: "right", offset: 0.25 },
  });
  const downstream = addReport(doc);
  doc.connections.push({
    id: "slice-link-1",
    kind: "connection.flow",
    semanticFamily: "flowchart",
    semanticKind: "edge",
    version: 1,
    libraryRef: "core",
    ownerId: "flow-1",
    source: {
      componentId: "report-1",
      portId: "slice-out",
      objectId: "travel",
    },
    target: { componentId: downstream.id, portId: "in" },
    data: {},
    route: { mode: "straight" },
    style: {},
  });
  assert.deepEqual(validateConnections(doc, registry), []);

  const mismatch = structuredClone(doc);
  mismatch.connections[1]!.source.objectId = "equipment";
  assert.ok(codes(mismatch).includes("ENDPOINT_OBJECT_MISMATCH"));

  const missingEndpointObject = structuredClone(doc);
  delete (missingEndpointObject.connections[1]!.source as { objectId?: string })
    .objectId;
  assert.ok(codes(missingEndpointObject).includes("ENDPOINT_OBJECT_MISMATCH"));

  const componentPortWithObject = structuredClone(doc);
  componentPortWithObject.connections[0]!.source.objectId = "travel";
  assert.ok(
    codes(componentPortWithObject).includes("ENDPOINT_OBJECT_MISMATCH"),
  );
});

test("ports validate binding scope, object identity, role, direction, connection kind and offset", () => {
  const wrongBinding = flowchartDocument();
  const wrongBindingPie = wrongBinding.components.find(
    (component) => component.id === "report-1",
  )!;
  (wrongBindingPie.ports as (typeof wrongBindingPie.ports)[number][]).push({
    id: "slice-out-travel-1",
    ruleId: "slice-out",
    bind: { scope: "object", objectId: "travel", role: "slice" },
    position: { side: "right", offset: 0.2 },
  });
  const wrongBindingRegistry: ComponentDefinitionRegistryLike = {
    resolve(lookup: ComponentLookupLike) {
      const resolved = definitions.find(
        (item) => item.kind === lookup.kind && item.version === lookup.version,
      );
      if (resolved?.kind !== "flowchart.node") return resolved;
      return {
        ...resolved,
        portRules: resolved.portRules.map((rule) =>
          rule.id === "slice-out"
            ? { ...rule, binding: "component" as const }
            : rule,
        ),
      };
    },
  };
  assert.ok(
    validateConnections(wrongBinding, wrongBindingRegistry).some(
      (issue) => issue.code === "PORT_BINDING_MISMATCH",
    ),
  );

  const wrongDirection = flowchartDocument();
  wrongDirection.connections[0]!.source.componentId = "report-1";
  wrongDirection.connections[0]!.source.portId = "in";
  wrongDirection.connections[0]!.target.componentId = "step-1";
  wrongDirection.connections[0]!.target.portId = "out";
  assert.ok(codes(wrongDirection).includes("PORT_DIRECTION_INVALID"));

  const wrongKind = flowchartDocument();
  wrongKind.connections[0]!.kind = "connection.unknown";
  assert.ok(codes(wrongKind).includes("CONNECTION_KIND_NOT_ALLOWED"));

  const badOffset = flowchartDocument();
  badOffset.components[1]!.ports[0]!.position.offset = 1.01;
  assert.ok(codes(badOffset).includes("PORT_OFFSET_INVALID"));

  const nonFiniteOffset = flowchartDocument();
  nonFiniteOffset.components[1]!.ports[0]!.position.offset =
    Number.POSITIVE_INFINITY;
  assert.ok(codes(nonFiniteOffset).includes("PORT_OFFSET_INVALID"));

  const wrongRole = flowchartDocument();
  const report = wrongRole.components.find(
    (component) => component.id === "report-1",
  )!;
  (report.ports as (typeof report.ports)[number][]).push({
    id: "slice-out",
    ruleId: "slice-out",
    bind: { scope: "object", objectId: "travel", role: "legend" },
    position: { side: "right", offset: 0.2 },
  });
  assert.ok(codes(wrongRole).includes("PORT_OBJECT_ROLE_MISMATCH"));

  const wrongObjectTypeRegistry: ComponentDefinitionRegistryLike = {
    resolve(lookup: ComponentLookupLike) {
      const resolved = definitions.find(
        (item) => item.kind === lookup.kind && item.version === lookup.version,
      );
      if (resolved?.kind !== "flowchart.node") return resolved;
      return {
        ...resolved,
        dataSchema: {
          ...resolved.dataSchema,
          listObjects() {
            return [
              {
                componentId: "",
                objectId: "travel",
                objectType: "pie.other",
                role: "slice",
              },
            ];
          },
        },
      };
    },
  };
  const wrongObjectType = flowchartDocument();
  const wrongTypePie = wrongObjectType.components.find(
    (component) => component.id === "report-1",
  )!;
  (wrongTypePie.ports as (typeof wrongTypePie.ports)[number][]).push({
    id: "slice-out",
    ruleId: "slice-out",
    bind: { scope: "object", objectId: "travel", role: "slice" },
    position: { side: "right", offset: 0.2 },
  });
  assert.ok(
    validateConnections(wrongObjectType, wrongObjectTypeRegistry).some(
      (issue) => issue.code === "PORT_OBJECT_ROLE_MISMATCH",
    ),
  );
});

test("unknown components, ports, rules and objects fail closed", () => {
  const missingComponent = flowchartDocument();
  missingComponent.connections[0]!.source.componentId = "missing";
  assert.ok(codes(missingComponent).includes("UNKNOWN_COMPONENT"));

  const missingPort = flowchartDocument();
  missingPort.connections[0]!.source.portId = "missing";
  assert.ok(codes(missingPort).includes("UNKNOWN_PORT"));

  const unknownRule = definitions.map((item) =>
    item.kind === "flowchart.node"
      ? {
          ...item,
          portRules: item.portRules?.filter((rule) => rule.id !== "out"),
        }
      : item,
  );
  const unknownRuleRegistry: ComponentDefinitionRegistryLike = {
    resolve(lookup: ComponentLookupLike) {
      return unknownRule.find(
        (item) => item.kind === lookup.kind && item.version === lookup.version,
      ) as never;
    },
  };
  assert.ok(
    validateConnections(flowchartDocument(), unknownRuleRegistry).some(
      (issue) => issue.code === "PORT_RULE_NOT_FOUND",
    ),
  );

  const doc = flowchartDocument();
  const report = doc.components.find(
    (component) => component.id === "report-1",
  )!;
  (report.ports as (typeof report.ports)[number][]).push({
    id: "slice-out",
    ruleId: "slice-out",
    bind: { scope: "object", objectId: "missing-slice", role: "slice" },
    position: { side: "right", offset: 0.2 },
  });
  assert.ok(codes(doc).includes("UNKNOWN_PORT_OBJECT"));
});

test("duplicate component ids are owned by graph validation, not connection validation", () => {
  const duplicateComponent = flowchartDocument();
  duplicateComponent.components[1]!.id = duplicateComponent.components[0]!.id;
  assert.equal(
    codes(duplicateComponent).includes("DUPLICATE_COMPONENT_ID"),
    false,
  );
  assert.ok(
    validateGraphJsonV1(duplicateComponent).issues.some(
      (issue) => issue.code === "DUPLICATE_COMPONENT_ID",
    ),
  );
});
test("duplicate connection and portable ids are rejected deterministically", () => {
  const duplicatePort = flowchartDocument();
  duplicatePort.components[1]!.ports.push({
    ...duplicatePort.components[1]!.ports[0]!,
  });
  assert.ok(codes(duplicatePort).includes("DUPLICATE_PORT_ID"));

  const duplicateConnection = flowchartDocument();
  duplicateConnection.connections.push(
    structuredClone(duplicateConnection.connections[0]!),
  );
  assert.ok(codes(duplicateConnection).includes("DUPLICATE_CONNECTION_ID"));
});

test("Flow self connections require legal ports, semantic identity and the parent scope owner", () => {
  const doc = flowchartDocument();
  (
    doc.components.find((component) => component.id === "step-1")!
      .ports as ComponentV1["ports"][number][]
  ).push({
    id: "in",
    bind: { scope: "component" },
    position: { side: "left", offset: 0.5 },
  });
  doc.connections[0]!.target.componentId = "step-1";
  doc.connections[0]!.target.portId = "in";
  assert.deepEqual(codes(doc), []);

  const invalidPort = structuredClone(doc);
  invalidPort.connections[0]!.target.portId = "out";
  assert.ok(codes(invalidPort).includes("PORT_DIRECTION_INVALID"));

  const invalidOwner = structuredClone(doc);
  invalidOwner.connections[0]!.ownerId = "step-1";
  assert.ok(codes(invalidOwner).includes("CONNECTION_OWNER_MISMATCH"));

  const invalidKind = structuredClone(doc);
  invalidKind.connections[0]!.semanticKind = "unsupported";
  assert.ok(codes(invalidKind).includes("SELF_CONNECTION_NOT_ALLOWED"));
});

test("owner must be exactly the nearest common ancestor or null when none exists", () => {
  const nonLca = flowchartDocument();
  (nonLca.components as ComponentV1[]).push({
    id: "outer",
    kind: "flowchart.subgraph",
    semanticFamily: "flowchart",
    semanticKind: "subgraph",
    version: 1,
    libraryRef: "core",
    placement: { parentId: null, order: 1, mode: "free" },
    bounds: { x: 0, y: 0, width: 1000, height: 600 },
    data: {},
    layout: {},
    style: {},
    ports: [],
  });
  (nonLca.components[0]!.placement as { parentId: string | null }).parentId =
    "outer";
  (nonLca.components[0]!.placement as { slotId?: string }).slotId = "child";
  nonLca.connections[0]!.ownerId = "outer";
  assert.ok(codes(nonLca).includes("CONNECTION_OWNER_MISMATCH"));

  const nullWithCommonAncestor = flowchartDocument();
  nullWithCommonAncestor.connections[0]!.ownerId = null;
  assert.ok(
    codes(nullWithCommonAncestor).includes("CONNECTION_OWNER_MISMATCH"),
  );

  const rootWithoutCommonAncestor = flowchartDocument();
  const external: Mutable<ComponentV1> = {
    id: "external-1",
    kind: "flowchart.node",
    semanticFamily: "flowchart",
    semanticKind: "node",
    version: 1,
    libraryRef: "core",
    placement: { parentId: null, order: 1, mode: "free" },
    bounds: { x: 1000, y: 100, width: 120, height: 60 },
    data: {},
    layout: {},
    style: {},
    ports: [
      {
        id: "in",
        bind: { scope: "component" },
        position: { side: "left", offset: 0.5 },
      },
    ],
  };
  (rootWithoutCommonAncestor.components as ComponentV1[]).push(external);
  rootWithoutCommonAncestor.connections[0]!.target = {
    componentId: external.id,
    portId: "in",
  };
  rootWithoutCommonAncestor.connections[0]!.ownerId = null;
  assert.equal(
    nearestCommonAncestor(rootWithoutCommonAncestor, "step-1", external.id),
    null,
  );
  assert.deepEqual(
    validateConnections(rootWithoutCommonAncestor, registry),
    [],
  );

  const wrongNonNull = structuredClone(rootWithoutCommonAncestor);
  wrongNonNull.connections[0]!.ownerId = "flow-1";
  assert.ok(codes(wrongNonNull).includes("CONNECTION_OWNER_MISMATCH"));

  const missingOwner = flowchartDocument();
  missingOwner.connections[0]!.ownerId = "outside";
  assert.ok(codes(missingOwner).includes("CONNECTION_OWNER_MISMATCH"));
});

test("integrated GraphJson validation enables the same strict connection checks", () => {
  const withHierarchySlots = (): GraphJsonV1 => {
    const doc = flowchartDocument();
    (doc.components[1]!.placement as { slotId?: string }).slotId = "child";
    (doc.components[2]!.placement as { slotId?: string }).slotId = "child";
    doc.connections[0]!.ownerId = "flow-1";
    return doc;
  };
  const valid = validateGraphJsonV1(withHierarchySlots(), { registry });
  assert.equal(
    valid.valid,
    true,
    valid.valid
      ? ""
      : valid.issues
          .map((issue) => `${issue.code}@${issue.jsonPointer}`)
          .join("; "),
  );

  const invalid = withHierarchySlots();
  Object.assign(invalid.connections[0]!, { ownerId: "outside" });
  const result = validateGraphJsonV1(invalid, { registry });
  assert.equal(result.valid, false);
  assert.ok(
    result.issues.some((issue) => issue.code === "CONNECTION_OWNER_MISMATCH"),
  );
});

test("connection validation never mutates its input", () => {
  const doc = flowchartDocument();
  const before = structuredClone(doc);
  validateConnections(doc, registry);
  assert.deepEqual(doc, before);
});

test("component-bound ports reject a persisted ruleId", () => {
  const doc = flowchartDocument();
  (doc.components[1]!.ports[0] as { ruleId?: string }).ruleId = "out";
  assert.ok(codes(doc).includes("PORT_RULE_ID_NOT_ALLOWED"));
});

test("object-bound ports require exact ruleId, reject empty roles and preserve instance ids", () => {
  const missingRule = flowchartDocument();
  const missingRulePie = missingRule.components.find(
    (component) => component.id === "report-1",
  )!;
  (missingRulePie.ports as (typeof missingRulePie.ports)[number][]).push({
    id: "slice-out",
    bind: { scope: "object", objectId: "travel", role: "slice" },
    position: { side: "right", offset: 0.2 },
  } as never);
  assert.ok(codes(missingRule).includes("PORT_RULE_NOT_FOUND"));

  const wrongRule = flowchartDocument();
  const wrongRulePie = wrongRule.components.find(
    (component) => component.id === "report-1",
  )!;
  (wrongRulePie.ports as (typeof wrongRulePie.ports)[number][]).push({
    id: "slice-out",
    ruleId: "slice-missing",
    bind: { scope: "object", objectId: "travel", role: "slice" },
    position: { side: "right", offset: 0.2 },
  });
  assert.ok(
    validateConnections(wrongRule, registry).some(
      (issue) =>
        issue.code === "PORT_RULE_NOT_FOUND" &&
        issue.jsonPointer.endsWith("/ports/1/ruleId"),
    ),
  );

  const missingRole = flowchartDocument();
  const missingRolePie = missingRole.components.find(
    (component) => component.id === "report-1",
  )!;
  (missingRolePie.ports as (typeof missingRolePie.ports)[number][]).push({
    id: "slice-out",
    ruleId: "slice-out",
    bind: { scope: "object", objectId: "travel" },
    position: { side: "right", offset: 0.2 },
  } as never);
  assert.ok(codes(missingRole).includes("PORT_BINDING_MISMATCH"));

  const emptyRole = flowchartDocument();
  const emptyRolePie = emptyRole.components.find(
    (component) => component.id === "report-1",
  )!;
  (emptyRolePie.ports as (typeof emptyRolePie.ports)[number][]).push({
    id: "slice-out",
    ruleId: "slice-out",
    bind: { scope: "object", objectId: "travel", role: "" },
    position: { side: "right", offset: 0.2 },
  });
  assert.ok(codes(emptyRole).includes("PORT_BINDING_MISMATCH"));
  assert.ok(
    validateGraphJsonV1(emptyRole, { registry }).issues.some(
      (issue) => issue.code === "SCHEMA_VIOLATION",
    ),
  );

  const distinctId = flowchartDocument();
  const distinctPie = distinctId.components.find(
    (component) => component.id === "report-1",
  )!;
  (distinctPie.ports as (typeof distinctPie.ports)[number][]).push({
    id: "slice-out-travel-1",
    ruleId: "slice-out",
    bind: { scope: "object", objectId: "travel", role: "slice" },
    position: { side: "right", offset: 0.2 },
  });
  const downstream = addReport(distinctId);
  distinctId.connections.push({
    id: "slice-link-instance-1",
    kind: "connection.flow",
    semanticFamily: "flowchart",
    semanticKind: "edge",
    version: 1,
    libraryRef: "core",
    ownerId: "flow-1",
    source: {
      componentId: "report-1",
      portId: "slice-out-travel-1",
      objectId: "travel",
    },
    target: { componentId: downstream.id, portId: "in" },
    data: {},
    route: { mode: "straight" },
    style: {},
  });
  assert.deepEqual(validateConnections(distinctId, registry), []);
});
