import schema from "../../spec/schema.json" with { type: "json" };
import {
  type MermaidFamilyId,
  MERMAID_FAMILIES,
  editModelForFamily,
} from "./mermaid-families.js";
import {
  componentKindAliasesForFamily,
  canonicalComponentKindForFamily,
} from "./semantic-identity.js";
import {
  semanticKindRoleForFamily,
  semanticConnectorKindsForFamily,
} from "./semantic-kind-roles.js";
import { type ValidationIssue } from "./graph-json-v1/diagnostics.js";

/** Top-level identities derive from the existing alias and role authorities. */
const componentKinds = new Map(
  MERMAID_FAMILIES.map((family) => [
    family.id,
    Object.freeze(
      Object.fromEntries(
        Object.entries(componentKindAliasesForFamily(family.id)).filter(
          ([componentKind, semanticKind]) =>
            semanticKindRoleForFamily(family.id, semanticKind) ===
              (family.editModel === "N"
                ? "insertable-shape"
                : "semantic-root") &&
            componentKind ===
              canonicalComponentKindForFamily(family.id, semanticKind),
        ),
      ),
    ),
  ]),
);

/** Production port rules declare these two transport kinds; semantic roles stay family-exact. */
const connectionKinds = new Map(
  MERMAID_FAMILIES.map((family) => {
    const connectors = semanticConnectorKindsForFamily(family.id);
    return [
      family.id,
      Object.freeze(
        family.editModel !== "N"
          ? {}
          : {
              "connection.flow": connectors,
              "connection.relation": connectors,
              ...Object.fromEntries(
                Object.entries(componentKindAliasesForFamily(family.id))
                  .filter(
                    ([, kind]) =>
                      semanticKindRoleForFamily(family.id, kind) ===
                      "connector",
                  )
                  .map(([kind, semanticKind]) => [
                    kind,
                    Object.freeze([semanticKind]),
                  ]),
              ),
            },
      ) as Readonly<Record<string, readonly string[]>>,
    ] as const;
  }),
);

interface FamilyDataSchema {
  readonly properties: {
    readonly objects: {
      readonly items: {
        readonly properties: {
          readonly type: { readonly enum: readonly string[] };
        };
      };
    };
  };
}

// The schema is the protocol snapshot of production objectTypes. The closure
// tests compare every list to diagram-components without adding a runtime
// domain -> diagram-components dependency or guessing types from semantic roles.
const dataDefinitions = schema.$defs as unknown as Readonly<
  Record<string, FamilyDataSchema>
>;

const objectTypes = new Map(
  MERMAID_FAMILIES.map((family) => {
    const types =
      dataDefinitions["familyData_" + family.id]?.properties.objects.items
        .properties.type.enum;
    if (
      !Array.isArray(types) ||
      types.length === 0 ||
      types.some((type) => typeof type !== "string") ||
      new Set(types).size !== types.length
    ) {
      throw new Error("GRAPH_JSON_FAMILY_OBJECT_TYPES_INVALID:" + family.id);
    }
    return [family.id, Object.freeze([...types])] as const;
  }),
);

export function topLevelComponentKindsForFamily(
  family: MermaidFamilyId,
): Readonly<Record<string, string>> {
  return componentKinds.get(family)!;
}

export function topLevelConnectionKindsForFamily(
  family: MermaidFamilyId,
): Readonly<Record<string, readonly string[]>> {
  return connectionKinds.get(family)!;
}

export function semanticDataObjectTypesForFamily(
  family: MermaidFamilyId,
): readonly string[] {
  return objectTypes.get(family)!;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Protocol-reserved semantic objects always require production field/reference validation. */
export function hasSemanticObjects(data: unknown): boolean {
  return (
    isRecord(data) && Object.prototype.hasOwnProperty.call(data, "objects")
  );
}

function isSwimlaneOrientation(
  value: unknown,
): value is "horizontal" | "vertical" {
  return value === "horizontal" || value === "vertical";
}

/** Shared v1/legacy type gate. Object fields and references also need the production dataSchema. */
export function validateSemanticDataObjectTypes(
  family: MermaidFamilyId,
  data: unknown,
  jsonPointer: string,
  componentId: string,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const fail = (code: string, message: string, suffix: string) => {
    issues.push({
      code,
      severity: "error",
      message,
      jsonPointer: jsonPointer + suffix,
      componentId,
    });
  };
  const structured = editModelForFamily(family) !== "N";
  if (!isRecord(data)) {
    if (structured)
      fail(
        "COMPONENT_DATA_INVALID",
        family + " requires structured root data.",
        "",
      );
    return issues;
  }
  if (structured) {
    for (const key of Object.keys(data)) {
      if (key !== "objects")
        fail(
          "COMPONENT_DATA_INVALID",
          'Unknown structured root data field "' + key + '".',
          "/" + key.replaceAll("~", "~0").replaceAll("/", "~1"),
        );
    }
  }
  if (!Object.prototype.hasOwnProperty.call(data, "objects")) {
    if (structured)
      fail(
        "COMPONENT_DATA_INVALID",
        family + " root data requires objects.",
        "/objects",
      );
    return issues;
  }
  if (!Array.isArray(data.objects)) {
    fail(
      "COMPONENT_DATA_INVALID",
      "Semantic objects must be an array.",
      "/objects",
    );
    return issues;
  }
  // 空根允许存在：C/D 空态画布按 `objects.length === 0` 判定（data-canvas-empty-mode），
  // 导入事务的临时解析态也可能为 0。T16 的「空根不可保存」指的是缺家族根，
  // 不是根内 0 对象——那条由 familyContract 的 components.minItems=1 保证。
  if (data.objects.length > 10_000) {
    fail(
      "COMPONENT_DATA_INVALID",
      "Semantic objects must contain at most 10000 items.",
      "/objects",
    );
  }
  const allowed = semanticDataObjectTypesForFamily(family);
  let swimlaneOrientation: "horizontal" | "vertical" | undefined;
  data.objects.forEach((object, index) => {
    const pointer = "/objects/" + index;
    if (!isRecord(object)) {
      fail(
        "COMPONENT_DATA_INVALID",
        "Semantic object must be an object.",
        pointer,
      );
      return;
    }
    if (typeof object.id !== "string" || object.id.length === 0) {
      fail(
        "COMPONENT_DATA_INVALID",
        "Semantic object requires a non-empty id.",
        pointer + "/id",
      );
    }
    if (
      !structured &&
      typeof object.type === "string" &&
      semanticKindRoleForFamily(family, object.type) === "connector"
    ) {
      fail(
        "COMPONENT_OBJECT_CONNECTOR_FORBIDDEN",
        'Connector kind "' +
          object.type +
          '" must be a top-level connection, not a semantic object.',
        pointer + "/type",
      );
      return;
    }
    if (typeof object.type !== "string" || !allowed.includes(object.type)) {
      fail(
        "COMPONENT_OBJECT_TYPE_INVALID",
        'Semantic object type "' +
          String(object.type) +
          '" is not registered for ' +
          family +
          ".",
        pointer + "/type",
      );
      return;
    }
    if (
      family === "swimlanes" &&
      object.type === "lane" &&
      isSwimlaneOrientation(object.orientation)
    ) {
      if (swimlaneOrientation === undefined)
        swimlaneOrientation = object.orientation;
      else if (swimlaneOrientation !== object.orientation) {
        fail(
          "COMPONENT_OBJECT_ORIENTATION_MIXED",
          "All swimlane lanes in one root must use the same orientation.",
          pointer + "/orientation",
        );
      }
    }
  });
  return issues;
}
