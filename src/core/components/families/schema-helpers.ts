import {
  type MermaidFamilyId,
  type EditModel,
  type ComponentDefinition,
  type ComponentDataSchema,
  type SchemaContext,
  validateComponentDataValue,
  type SemanticObjectRef,
} from "../types.js";
import { type ResetFieldRule } from "../../domain/graph-json-v1/reset-policy.js";
import {
  type JsonValue,
  type JsonObject,
} from "../../domain/graph-json-v1/types.js";
import {
  type SemanticKindRole,
  semanticKindRoleForFamily,
  semanticConnectorKindsForFamily,
} from "../../domain/semantic-kind-roles.js";
import { validMarketingData } from "./marketing-data.js";
import { validateUsecaseActorMetadata } from "../../domain/usecase-actor.js";
import { flowResourceMetadataIssue } from "../../domain/flow-resource.js";
import { blockShapeMetadataIssue } from "../../domain/block-shapes.js";
import { assertObjectUnique } from "../objects.js";
import { validateZenUmlScopes } from "../../domain/zenuml-semantics.js";
import { validateTimelineSemantics } from "../../domain/timeline-semantics.js";
import { validateAgentflowStyles } from "../../domain/agentflow-styles.js";
import {
  validateSequenceLifecycle,
  validateSequenceActivationOwners,
} from "../../domain/sequence-lifecycle.js";
import { validateSequenceAutonumber } from "../../domain/sequence-autonumber.js";
import { validateSequenceFragmentSections } from "../../domain/sequence-fragment-sections.js";

export interface FamilyFieldSpec {
  readonly name: string;
  readonly kind:
    "string" | "number" | "boolean" | "enum" | "string-list" | "number-list";
  readonly optional?: boolean;
  /** Only explicitly reviewed string fields may represent an empty value. */
  readonly allowEmpty?: boolean;
  readonly min?: number;
  readonly max?: number;
  readonly integer?: boolean;
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly values?: readonly string[];
  readonly maxLength?: number;
  /** Explicit reviewed field policy; omission is unclassified. This declaration
   * never supplies per-value provenance or permission to delete editorOnly data.
   */
  readonly reset?: Readonly<Pick<ResetFieldRule, "category" | "policy">>;
  /**
   * 编辑器专属字段：Mermaid 语法里没有对应表达（典型是样式/布局微调），
   * 由编辑器写入 GraphJson、Mermaid 导入时为空。
   * T55 词汇对等审计据此把「注册表多余」与「编辑器扩展」分开：
   * editorOnly 字段不计入差集，其余差集才是真的要补 Mermaid 表达。
   */
  readonly editorOnly?: boolean;
}

export interface FamilyReferenceSpec {
  readonly field: string;
  readonly targetTypes: readonly string[];
  readonly many?: boolean;
}

export interface FamilyObjectTypeSpec {
  readonly type: string;
  readonly role: string;
  readonly fields: readonly FamilyFieldSpec[];
  readonly references?: readonly FamilyReferenceSpec[];
  readonly fixture: Readonly<Record<string, JsonValue>>;
}

export interface FamilyDataSpec {
  readonly family: MermaidFamilyId;
  readonly label: string;
  readonly editModel: EditModel;
  readonly libraryGroup: { readonly id: string; readonly label: string };
  readonly objectTypes: readonly FamilyObjectTypeSpec[];
  /**
   * 非图元元数据对象（不生成组件定义、不是调色板图元），存放在宿主组件的
   * `data.objects` 里。例如 flowchart 的 `click-link`（Mermaid `click` 语法的绑定）
   * 与 `class-style`（样式元数据）。
   *
   * 声明后，N 族节点的 data schema 会开一个受控的 `objects` 槽，
   * 每个条目的 `type` 必须是这里列出的值之一。
   */
  readonly metadataObjects?: readonly string[];
}

export const s = (
  name: string,
  options: Omit<FamilyFieldSpec, "name" | "kind"> = {},
): FamilyFieldSpec => ({ name, kind: "string", ...options });

export const n = (
  name: string,
  options: Omit<FamilyFieldSpec, "name" | "kind"> = {},
): FamilyFieldSpec => ({ name, kind: "number", ...options });

export const b = (
  name: string,
  options: Omit<FamilyFieldSpec, "name" | "kind"> = {},
): FamilyFieldSpec => ({ name, kind: "boolean", ...options });

export const e = (
  name: string,
  values: readonly string[],
  options: Omit<FamilyFieldSpec, "name" | "kind" | "values"> = {},
): FamilyFieldSpec => ({ name, kind: "enum", values, ...options });

export const sl = (
  name: string,
  options: Omit<FamilyFieldSpec, "name" | "kind"> = {},
): FamilyFieldSpec => ({ name, kind: "string-list", ...options });

export const nl = (
  name: string,
  options: Omit<FamilyFieldSpec, "name" | "kind"> = {},
): FamilyFieldSpec => ({ name, kind: "number-list", ...options });

export const r = (
  field: string,
  targetTypes: readonly string[],
  options: { readonly many?: boolean } = {},
): FamilyReferenceSpec => ({ field, targetTypes, ...options });

export interface FamilyObjectTypeInput {
  readonly fields: readonly FamilyFieldSpec[];
  readonly references?: readonly FamilyReferenceSpec[];
  readonly fixture: Readonly<Record<string, JsonValue>>;
}

export const ot = (
  role: string,
  input: FamilyObjectTypeInput,
): FamilyObjectTypeSpec => ({
  type: role,
  role,
  ...input,
});

const FORBIDDEN_FONT_FIELD =
  /^(?:fontFamily|fontSizePx|fontFiles?|fontFilePath|fontMetrics|customFonts|fontFace|fontFaces)$/i;

const MAX_OBJECTS = 10_000;

const MAX_STRING = 100_000;

const MAX_ARRAY = 10_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasOwn(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function validateField(
  field: FamilyFieldSpec,
  row: Record<string, unknown>,
  pointer: string,
  issue: (relative: string, code: string, message: string) => void,
): void {
  if (!hasOwn(row, field.name)) {
    if (!field.optional)
      issue(
        `${pointer}/${field.name}`,
        "FIELD_REQUIRED",
        `Field "${field.name}" is required.`,
      );
    return;
  }
  const value = row[field.name];
  if (field.kind === "string") {
    if (typeof value !== "string") {
      issue(
        `${pointer}/${field.name}`,
        "FIELD_TYPE_INVALID",
        `Field "${field.name}" must be a string.`,
      );
      return;
    }
    if (value.length === 0 && field.allowEmpty !== true)
      issue(
        `${pointer}/${field.name}`,
        "STRING_EMPTY",
        `Field "${field.name}" must not be empty.`,
      );
    if (value.length > (field.maxLength ?? MAX_STRING)) {
      issue(
        `${pointer}/${field.name}`,
        "STRING_TOO_LONG",
        `Field "${field.name}" exceeds its maximum length.`,
      );
    }
    return;
  }
  if (field.kind === "number") {
    if (typeof value !== "number") {
      issue(
        `${pointer}/${field.name}`,
        "FIELD_TYPE_INVALID",
        `Field "${field.name}" must be a number.`,
      );
      return;
    }
    if (!Number.isFinite(value)) {
      issue(
        `${pointer}/${field.name}`,
        "NUMBER_NOT_FINITE",
        `Field "${field.name}" must be finite.`,
      );
      return;
    }
    if (field.integer && !Number.isInteger(value)) {
      issue(
        `${pointer}/${field.name}`,
        "NUMBER_NOT_INTEGER",
        `Field "${field.name}" must be an integer.`,
      );
    }
    if (
      (field.min !== undefined && value < field.min) ||
      (field.max !== undefined && value > field.max)
    ) {
      issue(
        `${pointer}/${field.name}`,
        "NUMBER_OUT_OF_RANGE",
        `Field "${field.name}" is outside its allowed range.`,
      );
    }
    return;
  }
  if (field.kind === "boolean") {
    if (typeof value !== "boolean")
      issue(
        `${pointer}/${field.name}`,
        "FIELD_TYPE_INVALID",
        `Field "${field.name}" must be a boolean.`,
      );
    return;
  }
  if (field.kind === "enum") {
    if (typeof value !== "string" || !(field.values ?? []).includes(value)) {
      issue(
        `${pointer}/${field.name}`,
        "ENUM_INVALID",
        `Field "${field.name}" must use one of its declared enum values.`,
      );
    }
    return;
  }
  if (!Array.isArray(value)) {
    issue(
      `${pointer}/${field.name}`,
      "FIELD_TYPE_INVALID",
      `Field "${field.name}" must be an array.`,
    );
    return;
  }
  const minItems = field.minItems ?? 0;
  const maxItems = field.maxItems ?? MAX_ARRAY;
  if (value.length < minItems || value.length > maxItems) {
    issue(
      `${pointer}/${field.name}`,
      "ARRAY_LENGTH_INVALID",
      `Field "${field.name}" has an invalid item count.`,
    );
  }
  value.forEach((item, index) => {
    const itemPointer = `${pointer}/${field.name}/${index}`;
    if (field.kind === "string-list") {
      if (typeof item !== "string") {
        issue(
          itemPointer,
          "FIELD_TYPE_INVALID",
          `Field "${field.name}" items must be strings.`,
        );
      } else if (
        (item.length === 0 && field.allowEmpty !== true) ||
        item.length > (field.maxLength ?? MAX_STRING)
      ) {
        issue(
          itemPointer,
          "STRING_EMPTY",
          `Field "${field.name}" items must be non-empty strings within the length limit.`,
        );
      }
    } else if (typeof item !== "number") {
      issue(
        itemPointer,
        "FIELD_TYPE_INVALID",
        `Field "${field.name}" items must be numbers.`,
      );
    } else if (!Number.isFinite(item)) {
      issue(
        itemPointer,
        "NUMBER_NOT_FINITE",
        `Field "${field.name}" items must be finite.`,
      );
    }
  });
}

function editorFieldKind(
  field: FamilyFieldSpec,
): "text" | "number" | "boolean" | "enum" {
  if (field.kind === "number" || field.kind === "number-list") return "number";
  if (field.kind === "boolean") return "boolean";
  if (field.kind === "enum") return "enum";
  return "text";
}

export function createMinimalData(spec: FamilyDataSpec): JsonObject {
  return Object.freeze({
    // A control is legal persisted semantics, not a default visible sample.
    objects: spec.objectTypes
      .filter(
        (type) =>
          spec.family !== "sequence" ||
          !["autonumber", "fragment-section"].includes(type.type),
      )
      .map((type) => ({
        id: type.type,
        type: type.type,
        ...type.fixture,
      })),
  });
}

export type FamilyComponentShape = "simple" | "container" | "composite-node";

export interface FamilyContainerDataSpec {
  /** The single direct data type used by a container. It never creates internal objects. */
  readonly type: string;
  readonly fields: readonly FamilyFieldSpec[];
  readonly fixture: Readonly<Record<string, JsonValue>>;
}

export interface FamilyCompositeDataSpec<T extends JsonObject = JsonObject> {
  /** Root row type for object-list composites. */
  readonly rootType: string;
  /** Adapter-facing top-level fields that live beside `objects`. */
  readonly rootFields?: readonly FamilyFieldSpec[];
  /** Whether the root row must include object identity (`id`, `type`). */
  readonly includeRootIdentity?: boolean;
  /** Additional top-level fields that are not object rows. */
  readonly topLevelFields?: readonly FamilyFieldSpec[];
  /** Builds the schema fixture. Every composite shape must own this explicitly. */
  readonly fixture: (spec: FamilyDataSpec) => T;
}

export interface FamilyDefinitionOptions<T extends JsonObject = JsonObject> {
  readonly componentShape?: FamilyComponentShape;
  readonly kind?: string;
  readonly objectTypes?: readonly FamilyObjectTypeSpec[];
  readonly allowedKinds?: readonly {
    readonly kind: string;
    readonly role: SemanticKindRole;
  }[];
  readonly layoutId?: string;
  readonly allowExternalReferences?: boolean;
  readonly containerData?: FamilyContainerDataSpec;
  readonly compositeData?: FamilyCompositeDataSpec<T>;
}

/**
 * Explicit component-shape contract for every N-family kind that can be
 * inserted onto a canvas. This table is authoritative: shape is never
 * inferred from objectTypes.length.
 */
export const PRODUCTION_N7_COMPONENT_SHAPES = Object.freeze({
  flowchart: Object.freeze({ node: "simple", subgraph: "container" }),
  class: Object.freeze({
    class: "composite-node",
    namespace: "container",
    interface: "simple",
    note: "simple",
  }),
  state: Object.freeze({
    state: "simple",
    "composite-state": "container",
    "parallel-region": "container",
    choice: "simple",
    fork: "simple",
    join: "simple",
    note: "simple",
    terminator: "simple",
  }),
  er: Object.freeze({ entity: "composite-node" }),
  requirement: Object.freeze({
    requirement: "simple",
    element: "simple",
    "functional-requirement": "simple",
    "performance-requirement": "simple",
    "interface-requirement": "simple",
    "physical-requirement": "simple",
    "design-constraint": "simple",
  }),
  usecase: Object.freeze({
    actor: "simple",
    usecase: "simple",
    note: "simple",
    json: "simple",
    "system-boundary": "container",
    "standalone-boundary": "container",
  }),
  c4: Object.freeze({
    person: "simple",
    system: "simple",
    "enterprise-boundary": "container",
    "system-db": "simple",
  }),
} as const satisfies Readonly<
  Partial<
    Record<MermaidFamilyId, Readonly<Record<string, FamilyComponentShape>>>
  >
>);

type FamilyConnectorKind = "flow" | "relation";

const PRODUCTION_N7_CONNECTOR_KINDS = Object.freeze({
  flowchart: Object.freeze(["flow"]),
  class: Object.freeze(["relation"]),
  state: Object.freeze(["relation"]),
  er: Object.freeze(["relation"]),
  requirement: Object.freeze(["relation"]),
  usecase: Object.freeze(["relation"]),
  c4: Object.freeze(["relation"]),
} as const satisfies Readonly<
  Partial<Record<MermaidFamilyId, readonly FamilyConnectorKind[]>>
>);

function componentShapeForKind(
  family: MermaidFamilyId,
  kind: string,
): FamilyComponentShape | undefined {
  const shapes =
    PRODUCTION_N7_COMPONENT_SHAPES[
      family as keyof typeof PRODUCTION_N7_COMPONENT_SHAPES
    ];
  return shapes === undefined
    ? undefined
    : (shapes as Readonly<Record<string, FamilyComponentShape>>)[kind];
}

function connectionKindsForFamily(family: MermaidFamilyId): readonly string[] {
  const transports =
    PRODUCTION_N7_CONNECTOR_KINDS[
      family as keyof typeof PRODUCTION_N7_CONNECTOR_KINDS
    ] ?? [];
  return Object.freeze(transports.map((kind) => "connection." + kind));
}

function childrenForKind(
  family: MermaidFamilyId,
  parentKind: string,
): readonly { readonly kind: string }[] {
  const explicit: Readonly<Record<string, readonly string[]>> = {
    "flowchart.subgraph": ["flowchart.node", "flowchart.subgraph"],
    "class.namespace": ["class.namespace", "class.class", "class.note"],
    "state.composite-state": [
      "state.state",
      "state.composite-state",
      "state.parallel-region",
      "state.choice",
      "state.fork",
      "state.join",
      "state.note",
      "state.terminator",
    ],
    "state.parallel-region": [
      "state.state",
      "state.composite-state",
      "state.choice",
      "state.fork",
      "state.join",
      "state.note",
      "state.terminator",
    ],
    "usecase.system-boundary": ["usecase.actor", "usecase.usecase"],
    "usecase.standalone-boundary": ["usecase.actor", "usecase.usecase"],
    "c4.enterprise-boundary": [
      "c4.person",
      "c4.system",
      "c4.system-db",
      "c4.enterprise-boundary",
    ],
  };
  return Object.freeze(
    (explicit[family + "." + parentKind] ?? []).map((kind) =>
      Object.freeze({ kind }),
    ),
  );
}

function editorFields(type: FamilyObjectTypeSpec) {
  return Object.freeze(
    type.fields.map((field) =>
      Object.freeze({
        id: field.name,
        kind: editorFieldKind(field),
        label: field.name,
        required: field.optional !== true,
      }),
    ),
  );
}

function directFieldsDataSchema(
  family: MermaidFamilyId,
  definitionKind: string,
  type: string,
  fields: readonly FamilyFieldSpec[],
  metadataObjects: readonly string[] = [],
): ComponentDataSchema<JsonObject> {
  return Object.freeze({
    id: definitionKind + ".data",
    version: 1,
    validate(value: unknown, context: SchemaContext) {
      return validateComponentDataValue<JsonObject>(
        value,
        context,
        (input, issue) => {
          if (!isRecord(input)) {
            issue("/", "OBJECT_REQUIRED", type + " data must be an object.");
            return;
          }
          const allowed = new Set(fields.map((field) => field.name));
          // 元数据对象槽：只有声明了 metadataObjects 的家族才允许 data.objects
          const acceptsMetadata = metadataObjects.length > 0;
          const metadataAllowed = new Set(metadataObjects);
          if (acceptsMetadata) allowed.add("objects");
          // Legacy appearances carry semantic parameters, never sampled geometry.
          if (
            family === "flowchart" &&
            type === "node" &&
            hasOwn(input, "marketing")
          ) {
            const shape = context.nodeShape ?? input.shape;
            allowed.add("marketing");
            if (
              (input.shape !== undefined && input.shape !== shape) ||
              !validMarketingData(shape, input.marketing)
            ) {
              issue(
                "/marketing",
                "MARKETING_DATA_INVALID",
                "Invalid marketing parameters for the declared shape.",
              );
            }
          }
          for (const key of Object.keys(input)) {
            if (FORBIDDEN_FONT_FIELD.test(key)) {
              issue(
                "/" + key,
                "FONT_PROPERTY_NOT_ALLOWED",
                "Font identity, files, metrics and px font sizes are not part of the data contract.",
              );
            } else if (!allowed.has(key)) {
              issue(
                "/" + key,
                "UNKNOWN_FIELD",
                'Unknown field "' + key + '" for ' + type + ".",
              );
            }
          }
          if (acceptsMetadata && Object.hasOwn(input, "objects")) {
            const hosted = input.objects;
            if (!Array.isArray(hosted)) {
              issue(
                "/objects",
                "METADATA_OBJECTS_INVALID",
                "objects must be an array.",
              );
            } else {
              hosted.forEach((entry, index) => {
                const record =
                  entry !== null &&
                  typeof entry === "object" &&
                  !Array.isArray(entry)
                    ? (entry as Record<string, unknown>)
                    : undefined;
                if (!record) {
                  issue(
                    "/objects/" + index,
                    "METADATA_OBJECTS_INVALID",
                    "Metadata object entries must be objects.",
                  );
                  return;
                }
                if (typeof record.id !== "string" || record.id.length === 0) {
                  issue(
                    "/objects/" + index + "/id",
                    "METADATA_OBJECTS_INVALID",
                    "Metadata object requires a non-empty id.",
                  );
                }
                const objectType =
                  typeof record.type === "string" ? record.type : "";
                if (!metadataAllowed.has(objectType)) {
                  issue(
                    "/objects/" + index + "/type",
                    "METADATA_OBJECT_TYPE_INVALID",
                    'Metadata object type "' +
                      objectType +
                      '" is not declared by ' +
                      family +
                      ".",
                  );
                }
              });
            }
          }
          for (const field of fields) validateField(field, input, "", issue);
          if (family === "usecase" && type === "actor")
            validateUsecaseActorMetadata(input, issue);
          if (family === "flowchart" && type === "node") {
            const resourceIssue = flowResourceMetadataIssue(input);
            if (resourceIssue)
              issue("/shape", "FLOW_RESOURCE_METADATA_INVALID", resourceIssue);
          }
        },
      );
    },
    listObjects() {
      return Object.freeze([]);
    },
  });
}

function assertValidFixture(
  schema: ComponentDataSchema<JsonObject>,
  fixture: JsonObject,
  family: MermaidFamilyId,
): void {
  const validation = schema.validate(fixture, {
    componentId: family + "-fixture",
    jsonPointer: "/data",
  });
  if (!validation.valid) {
    throw new Error(
      "FAMILY_MINIMAL_FIXTURE_INVALID:" +
        family +
        ":" +
        validation.issues.map((issue) => issue.code).join(","),
    );
  }
}

export function createFamilyDefinition<T extends JsonObject = JsonObject>(
  spec: FamilyDataSpec,
  options: FamilyDefinitionOptions<T> = {},
): ComponentDefinition<JsonObject> {
  const isN = spec.editModel === "N";
  const primaryType = options.objectTypes?.[0] ?? spec.objectTypes[0];
  if (!primaryType) throw new Error("FAMILY_SCHEMA_EMPTY:" + spec.family);
  const componentShape = isN
    ? (options.componentShape ??
      componentShapeForKind(spec.family, primaryType.type))
    : "composite-node";
  if (componentShape === undefined) {
    throw new Error(
      "FAMILY_COMPONENT_SHAPE_MISSING:" + spec.family + ":" + primaryType.type,
    );
  }

  const definitionKind =
    options.kind ??
    (isN ? spec.family + "." + primaryType.type : "mermaid." + spec.family);
  const scopedObjectTypes = options.objectTypes ?? spec.objectTypes;
  const internalTypes =
    componentShape === "composite-node" ? scopedObjectTypes : Object.freeze([]);
  const referencedTypeNames = new Set([
    ...internalTypes.map((type) => type.type),
    ...(componentShape === "composite-node" &&
    options.compositeData !== undefined
      ? [options.compositeData.rootType]
      : []),
  ]);
  for (const type of internalTypes) {
    if (type.type !== type.role)
      throw new Error(
        "FAMILY_OBJECT_TYPE_INVALID:" + spec.family + ":" + type.type,
      );
    if (type.fields.length === 0)
      throw new Error(
        "FAMILY_SCHEMA_FIELDS_EMPTY:" + spec.family + ":" + type.type,
      );
    for (const field of type.fields) {
      if (
        field.name === "id" ||
        field.name === "type" ||
        FORBIDDEN_FONT_FIELD.test(field.name)
      ) {
        throw new Error(
          "FAMILY_FIELD_INVALID:" +
            spec.family +
            ":" +
            type.type +
            ":" +
            field.name,
        );
      }
    }
  }
  for (const type of internalTypes) {
    for (const reference of type.references ?? []) {
      if (reference.targetTypes.length === 0) {
        throw new Error(
          "FAMILY_REFERENCE_TARGET_INVALID:" +
            spec.family +
            ":" +
            type.type +
            ":" +
            reference.field,
        );
      }
      if (
        componentShape === "composite-node" &&
        reference.targetTypes.some((target) => !referencedTypeNames.has(target))
      ) {
        throw new Error(
          "FAMILY_REFERENCE_TARGET_INVALID:" +
            spec.family +
            ":" +
            type.type +
            ":" +
            reference.field,
        );
      }
    }
  }

  let dataSchema: ComponentDataSchema<JsonObject>;
  let fixtureData: JsonObject;
  if (componentShape === "simple") {
    if (scopedObjectTypes.length !== 1)
      throw new Error(
        "FAMILY_SIMPLE_SHAPE_CARDINALITY:" + spec.family + ":" + definitionKind,
      );
    dataSchema = directFieldsDataSchema(
      spec.family,
      definitionKind,
      primaryType.type,
      primaryType.fields,
      spec.metadataObjects ?? [],
    );
    fixtureData = { ...primaryType.fixture };
  } else if (componentShape === "container") {
    if (!options.containerData)
      throw new Error(
        "FAMILY_CONTAINER_DATA_MISSING:" + spec.family + ":" + definitionKind,
      );
    dataSchema = directFieldsDataSchema(
      spec.family,
      definitionKind,
      options.containerData.type,
      options.containerData.fields,
      spec.metadataObjects ?? [],
    );
    fixtureData = { ...options.containerData.fixture };
  } else if (!isN) {
    dataSchema = legacyCompositeDataSchema(spec, definitionKind);
    fixtureData = createMinimalData(spec);
  } else {
    const composite = options.compositeData;
    if (!composite)
      throw new Error(
        "FAMILY_COMPOSITE_DATA_MISSING:" + spec.family + ":" + definitionKind,
      );
    const byType = new Map(internalTypes.map((type) => [type.type, type]));
    if (!byType.has(composite.rootType))
      byType.set(composite.rootType, primaryType);
    dataSchema = compileCompositeDataSchema({
      definitionKind,
      rootType: composite.rootType,
      includeRootIdentity: composite.includeRootIdentity ?? false,
      rootFields: composite.rootFields ?? [],
      topLevelFields: composite.topLevelFields ?? [],
      objectTypes: internalTypes,
      family: spec.family,
      byType,
    });
    fixtureData = composite.fixture(spec);
  }
  assertValidFixture(dataSchema, fixtureData, spec.family);

  const allowedKinds =
    options.allowedKinds ??
    (isN
      ? Object.freeze(
          scopedObjectTypes.flatMap((type) => {
            const role = semanticKindRoleForFamily(spec.family, type.type);
            if (role !== "insertable-shape" && role !== "connector") return [];
            return [Object.freeze({ kind: type.type, role })];
          }),
        )
      : Object.freeze([
          Object.freeze({ kind: spec.family, role: "semantic-root" as const }),
        ]));
  const slots =
    componentShape === "container"
      ? Object.freeze([
          Object.freeze({
            id: "children",
            label: "Children",
            accepts: childrenForKind(spec.family, primaryType.type),
          }),
        ])
      : Object.freeze([]);
  // A composite State is also a transition endpoint, including [*] entries/exits.
  const connectsAsState =
    spec.family === "state" && primaryType.type === "composite-state";
  const connectsAsFlowSubgraph =
    spec.family === "flowchart" && primaryType.type === "subgraph";
  const connectsAsC4Boundary =
    spec.family === "c4" && primaryType.type === "enterprise-boundary";
  const stateAnnotation =
    spec.family === "state" &&
    (primaryType.type === "note" || primaryType.type === "parallel-region");
  const portRules =
    isN &&
    !stateAnnotation &&
    (componentShape !== "container" ||
      connectsAsState ||
      connectsAsFlowSubgraph ||
      connectsAsC4Boundary)
      ? Object.freeze([
          Object.freeze({
            id: primaryType.type + "-in",
            binding: "component" as const,
            direction: "in" as const,
            connectionKinds: connectionKindsForFamily(spec.family),
          }),
          Object.freeze({
            id: primaryType.type + "-out",
            binding: "component" as const,
            direction: "out" as const,
            connectionKinds: connectionKindsForFamily(spec.family),
          }),
        ])
      : Object.freeze([]);
  const objects =
    componentShape === "composite-node"
      ? {
          objects: {
            types: Object.freeze(
              internalTypes.map((type) => ({
                objectType: type.type,
                role: type.role,
                idField: "id",
              })),
            ),
          },
        }
      : {};
  const editor =
    componentShape === "composite-node"
      ? { id: definitionKind + ".editor", kind: "object-list" as const }
      : {
          id: definitionKind + ".editor",
          kind: "form" as const,
          fields: editorFields(primaryType),
        };

  return Object.freeze({
    kind: definitionKind,
    version: 1,
    semanticFamily: spec.family,
    editModel: spec.editModel,
    allowedKinds: Object.freeze(
      allowedKinds.map((item) => Object.freeze({ ...item })),
    ),
    libraryGroup: { ...spec.libraryGroup },
    dataSchema,
    ...objects,
    slots,
    portRules,
    editor,
    layoutId: options.layoutId ?? definitionKind,
    commands: [],
    exportPolicy: {
      preferred: spec.editModel === "D" ? ("G" as const) : ("E" as const),
      candidates: Object.freeze(
        spec.editModel === "D"
          ? (["G", "S"] as const)
          : (["E", "G", "S"] as const),
      ),
    },
  });
}

interface CompositeSchemaInput {
  readonly definitionKind: string;
  readonly family: MermaidFamilyId;
  readonly rootType: string;
  readonly includeRootIdentity: boolean;
  readonly rootFields: readonly FamilyFieldSpec[];
  readonly topLevelFields: readonly FamilyFieldSpec[];
  readonly objectTypes: readonly FamilyObjectTypeSpec[];
  readonly byType: ReadonlyMap<string, FamilyObjectTypeSpec>;
}

function compileCompositeDataSchema(
  input: CompositeSchemaInput,
): ComponentDataSchema<JsonObject> {
  const topLevelNames = new Set([
    "objects",
    ...input.topLevelFields.map((field) => field.name),
  ]);
  return Object.freeze({
    id: input.definitionKind + ".data",
    version: 1,
    validate(value: unknown, context: SchemaContext) {
      return validateComponentDataValue<JsonObject>(
        value,
        context,
        (raw, issue) => {
          if (!isRecord(raw)) {
            issue(
              "/",
              "OBJECT_REQUIRED",
              "Composite node data must be an object.",
            );
            return;
          }
          for (const key of Object.keys(raw)) {
            if (FORBIDDEN_FONT_FIELD.test(key)) {
              issue(
                "/" + key,
                "FONT_PROPERTY_NOT_ALLOWED",
                "Font identity, files, metrics and px font sizes are not part of the data contract.",
              );
            } else if (!topLevelNames.has(key)) {
              issue(
                "/" + key,
                "UNKNOWN_FIELD",
                'Unknown top-level field "' + key + '".',
              );
            }
          }
          for (const field of input.topLevelFields)
            validateField(field, raw, "", issue);
          if (!hasOwn(raw, "objects")) {
            issue(
              "/objects",
              "OBJECTS_REQUIRED",
              "Composite node data requires an objects array.",
            );
            return;
          }
          const objects = raw.objects;
          if (!Array.isArray(objects)) {
            issue(
              "/objects",
              "FIELD_TYPE_INVALID",
              "objects must be an array.",
            );
            return;
          }
          if (objects.length > MAX_OBJECTS)
            issue(
              "/objects",
              "ARRAY_LENGTH_INVALID",
              "objects exceeds the maximum item count.",
            );
          const identities: SemanticObjectRef[] = [];
          const rootCandidates: Record<string, unknown>[] = [];
          objects.forEach((candidate, index) => {
            const pointer = "/objects/" + index;
            if (!isRecord(candidate)) {
              issue(
                pointer,
                "OBJECT_REQUIRED",
                "Semantic object must be an object.",
              );
              return;
            }
            const typeValue = candidate.type;
            const type =
              typeof typeValue === "string"
                ? input.byType.get(typeValue)
                : undefined;
            if (!type) {
              issue(
                pointer + "/type",
                "OBJECT_TYPE_INVALID",
                "Unknown semantic object type.",
              );
              return;
            }
            if (type.type === input.rootType && input.includeRootIdentity)
              rootCandidates.push(candidate);
            const id = candidate.id;
            if (typeof id !== "string" || id.length === 0) {
              issue(
                pointer + "/id",
                "FIELD_TYPE_INVALID",
                "Semantic object requires a non-empty string id.",
              );
            } else if (
              type.type !== input.rootType ||
              input.includeRootIdentity
            ) {
              identities.push({
                componentId: "",
                objectId: id,
                objectType: type.type,
                role: type.role,
              });
            }
            const allowed = new Set([
              "id",
              "type",
              ...type.fields.map((field) => field.name),
            ]);
            for (const key of Object.keys(candidate)) {
              if (FORBIDDEN_FONT_FIELD.test(key))
                issue(
                  pointer + "/" + key,
                  "FONT_PROPERTY_NOT_ALLOWED",
                  "Font properties are not allowed.",
                );
              else if (!allowed.has(key))
                issue(
                  pointer + "/" + key,
                  "UNKNOWN_FIELD",
                  'Unknown field "' + key + '".',
                );
            }
            for (const field of type.fields) {
              if (field.name === "id" || field.name === "type") continue;
              validateField(field, candidate, pointer, issue);
            }
            if (input.family === "block" && candidate.type === "block") {
              const message = blockShapeMetadataIssue(
                candidate.shape,
                candidate.directions,
              );
              if (message)
                issue(pointer + "/shape", "BLOCK_SHAPE_INVALID", message);
            }
          });
          for (const field of input.rootFields) {
            if (
              input.includeRootIdentity &&
              (field.name === "id" || field.name === "type")
            )
              continue;
            validateField(field, raw, "", issue);
          }
          assertObjectUnique(identities, (duplicate) => {
            issue(
              "/objects",
              "DUPLICATE_OBJECT_ID",
              'Semantic object id "' + duplicate.objectId + '" is duplicated.',
              { objectId: duplicate.objectId },
            );
          });
          const rootType = input.byType.get(input.rootType);
          if (rootType === undefined && input.includeRootIdentity) return;
          if (input.includeRootIdentity) {
            if (rootCandidates.length === 0)
              issue(
                "/objects",
                "ROOT_OBJECT_REQUIRED",
                "A root object is required.",
              );
            if (rootCandidates.length > 1)
              issue(
                "/objects",
                "ROOT_OBJECT_DUPLICATE",
                "Only one root object is allowed.",
              );
          }
          const byId = new Map(
            identities.map((identity) => [identity.objectId, identity]),
          );
          if (input.family === "zenuml")
            validateZenUmlScopes(objects.filter(isRecord), issue);
          if (input.family === "timeline")
            validateTimelineSemantics(objects.filter(isRecord), issue);
          if (input.family === "agentflow")
            validateAgentflowStyles(objects.filter(isRecord), issue);
          if (input.family === "architecture") {
            const orders = new Set<number>();
            objects.forEach((candidate, index) => {
              if (!isRecord(candidate) || candidate.type !== "alignment")
                return;
              const members = candidate.memberIds,
                order = candidate.order;
              if (
                Array.isArray(members) &&
                new Set(members).size !== members.length
              )
                issue(
                  `/objects/${index}/memberIds`,
                  "ARCHITECTURE_ALIGNMENT_MEMBERS_INVALID",
                  "Alignment members must be distinct.",
                  { objectId: String(candidate.id) },
                );
              if (
                typeof order !== "number" ||
                !Number.isSafeInteger(order) ||
                order < 0 ||
                orders.has(order)
              )
                issue(
                  `/objects/${index}/order`,
                  "ARCHITECTURE_ALIGNMENT_ORDER_INVALID",
                  "Alignment declaration order must be a unique non-negative safe integer.",
                  { objectId: String(candidate.id) },
                );
              if (typeof order === "number") orders.add(order);
            });
          }
          if (input.family === "eventmodeling") {
            const names = new Set<string>(),
              orders = new Set<number>();
            objects.forEach((candidate, index) => {
              if (!isRecord(candidate)) return;
              const details =
                typeof candidate.id === "string"
                  ? { objectId: candidate.id }
                  : {};
              if (
                candidate.type === "time-frame" &&
                candidate.dataEntityId !== undefined &&
                candidate.inlineData !== undefined
              )
                issue(
                  "/objects/" + index + "/dataEntityId",
                  "EVENTMODELING_DATA_REFERENCE_CONFLICT",
                  "Named and inline data cannot compete.",
                  details,
                );
              if (candidate.type !== "data-entity") return;
              const name = candidate.name,
                order = candidate.order,
                payload = candidate.payload;
              const token =
                typeof payload === "string"
                  ? /^\{[\t ]*\r?\n(?:[\S\s]*?\r?\n)?\}(?:\r?\n|(?!\S))/.exec(
                      payload,
                    )
                  : null;
              if (
                typeof name !== "string" ||
                !/^[A-Za-z_]\w*$/.test(name) ||
                names.has(name)
              )
                issue(
                  "/objects/" + index + "/name",
                  "EVENTMODELING_DATA_ENTITY_NAME_INVALID",
                  "Named data declarations require unique official identifiers.",
                  details,
                );
              if (typeof payload !== "string" || token?.[0] !== payload)
                issue(
                  "/objects/" + index + "/payload",
                  "EVENTMODELING_DATA_ENTITY_BLOCK_INVALID",
                  "Keep the complete official multiline data block token.",
                  details,
                );
              if (
                typeof order !== "number" ||
                !Number.isSafeInteger(order) ||
                order < 0 ||
                orders.has(order)
              )
                issue(
                  "/objects/" + index + "/order",
                  "EVENTMODELING_DATA_ENTITY_ORDER_INVALID",
                  "Named data declaration order must be unique.",
                  details,
                );
              if (typeof name === "string") names.add(name);
              if (typeof order === "number") orders.add(order);
            });
          }
          if (input.family === "sequence") {
            validateSequenceLifecycle(objects.filter(isRecord), issue);
            validateSequenceActivationOwners(objects.filter(isRecord), issue);
            validateSequenceAutonumber(objects.filter(isRecord), issue);
            validateSequenceFragmentSections(objects.filter(isRecord), issue);
          }
          const implicitRootId = input.includeRootIdentity
            ? undefined
            : input.definitionKind;
          objects.forEach((candidate, index) => {
            if (!isRecord(candidate) || typeof candidate.type !== "string")
              return;
            const referenceOwner = input.byType.get(candidate.type);
            if (!referenceOwner) return;
            for (const reference of referenceOwner.references ?? []) {
              const rawReference = candidate[reference.field];
              const values =
                reference.many && Array.isArray(rawReference)
                  ? rawReference
                  : [rawReference];
              for (const targetId of values) {
                if (typeof targetId !== "string" || targetId.length === 0)
                  continue;
                const target = byId.get(targetId);
                if (target !== undefined) {
                  if (!reference.targetTypes.includes(target.objectType)) {
                    issue(
                      "/objects/" + index + "/" + reference.field,
                      "REFERENCE_TYPE_MISMATCH",
                      "Reference target type does not match.",
                    );
                  }
                  continue;
                }
                const referencesOwningRoot =
                  !input.includeRootIdentity &&
                  reference.targetTypes.includes(input.rootType);
                if (
                  referencesOwningRoot &&
                  reference.targetTypes.length === 1 &&
                  targetId === implicitRootId
                )
                  continue;
                issue(
                  "/objects/" + index + "/" + reference.field,
                  "REFERENCE_NOT_FOUND",
                  'Reference target "' + targetId + '" does not exist.',
                  { objectId: String(candidate.id ?? "") },
                );
              }
            }
          });
        },
      );
    },
    listObjects(value: JsonObject, context: SchemaContext = {}) {
      const objects = value.objects;
      if (!Array.isArray(objects)) return [];
      return objects.flatMap((candidate) => {
        if (!isRecord(candidate) || typeof candidate.type !== "string")
          return [];
        const type = input.byType.get(candidate.type);
        if (!type || typeof candidate.id !== "string") return [];
        if (!input.includeRootIdentity && type.type === input.rootType)
          return [];
        return [
          {
            componentId: context.componentId ?? "",
            objectId: candidate.id,
            objectType: type.type,
            role: type.role,
          },
        ];
      });
    },
  });
}

// Reserved synthetic owner id; never collides with an internal object type.
const COMPONENT_OWNER_TYPE = "__component__";

const CLASS_COMPOSITE_INTERNAL_TYPES = Object.freeze([
  "class",
  "attribute",
  "method",
  "abstract-stereotype",
  "note",
]);

const ER_COMPOSITE_INTERNAL_TYPES = Object.freeze([
  "attribute",
  "key-constraint",
]);

function legacyCompositeDataSchema(
  spec: FamilyDataSpec,
  definitionKind: string,
): ComponentDataSchema<JsonObject> {
  return compileCompositeDataSchema({
    definitionKind,
    family: spec.family,
    rootType: COMPONENT_OWNER_TYPE,
    includeRootIdentity: false,
    rootFields: [],
    topLevelFields: [],
    objectTypes: spec.objectTypes,
    byType: new Map(spec.objectTypes.map((type) => [type.type, type])),
  });
}

export function createFamilyDefinitions(
  spec: FamilyDataSpec,
): readonly ComponentDefinition<JsonObject>[] {
  if (spec.editModel !== "N")
    return Object.freeze([createFamilyDefinition(spec)]);
  const shapes = PRODUCTION_N7_COMPONENT_SHAPES[
    spec.family as keyof typeof PRODUCTION_N7_COMPONENT_SHAPES
  ] as Readonly<Record<string, FamilyComponentShape>> | undefined;
  if (!shapes)
    throw new Error("FAMILY_COMPONENT_SHAPES_MISSING:" + spec.family);
  const byType = new Map(spec.objectTypes.map((type) => [type.type, type]));
  const declaredShapes = Object.entries(shapes).filter(
    ([kind]) =>
      byType.has(kind) &&
      semanticKindRoleForFamily(spec.family, kind) === "insertable-shape",
  );
  const definitions = declaredShapes.map(([kind, componentShape]) => {
    const type = byType.get(kind);
    if (!type)
      throw new Error(
        "FAMILY_COMPONENT_SHAPE_TYPE_MISSING:" + spec.family + ":" + kind,
      );
    const role: SemanticKindRole = "insertable-shape";
    const allowedKinds = Object.freeze([
      Object.freeze({ kind, role }),
    ] as const);
    if (componentShape === "composite-node") {
      const internalTypes =
        kind === "class"
          ? CLASS_COMPOSITE_INTERNAL_TYPES
          : kind === "entity"
            ? ER_COMPOSITE_INTERNAL_TYPES
            : [kind];
      const objectTypes = Object.freeze(
        internalTypes.map((internal) => {
          const internalType = byType.get(internal);
          if (!internalType)
            throw new Error(
              "FAMILY_COMPOSITE_INTERNAL_TYPE_MISSING:" +
                spec.family +
                ":" +
                internal,
            );
          return internalType;
        }),
      );
      return createFamilyDefinition(spec, {
        kind: spec.family + "." + kind,
        componentShape,
        objectTypes,
        allowedKinds,
        layoutId: "mermaid." + spec.family + "." + kind,
        compositeData:
          kind === "class"
            ? {
                rootType: "class",
                includeRootIdentity: true,
                fixture: () => ({
                  objects: objectTypes.map((item) => ({
                    id: item.type,
                    type: item.type,
                    ...item.fixture,
                  })),
                }),
              }
            : {
                rootType: "entity",
                includeRootIdentity: false,
                rootFields: byType.get("entity")?.fields ?? [],
                topLevelFields: byType.get("entity")?.fields ?? [],
                fixture: (familySpec) => ({
                  label: familySpec.objectTypes.find(
                    (item) => item.type === "entity",
                  )?.fixture.label,
                  objects: objectTypes
                    .filter((item) => item.type !== "entity")
                    .map((item) => ({
                      id: item.type,
                      type: item.type,
                      ...item.fixture,
                      ...(item.type === "attribute" ||
                      item.type === "key-constraint"
                        ? { entityId: "er.entity" }
                        : {}),
                      ...(item.type === "key-constraint"
                        ? { attributeIds: ["attribute"] }
                        : {}),
                    })),
                }),
              },
      });
    }
    return createFamilyDefinition(spec, {
      kind: spec.family + "." + kind,
      componentShape,
      objectTypes: Object.freeze([type]),
      allowedKinds,
      layoutId: "mermaid." + spec.family + "." + kind,
      ...(componentShape === "container"
        ? {
            containerData: {
              type: kind,
              fields: type.fields,
              fixture: type.fixture,
            },
          }
        : {}),
    });
  });
  if (definitions.length === 0)
    throw new Error("FAMILY_INSERTABLE_DEFINITIONS_EMPTY:" + spec.family);
  return Object.freeze(definitions);
}

function connectorKindsForFamily(
  family: MermaidFamilyId,
): readonly { readonly kind: string; readonly role: "connector" }[] {
  return Object.freeze(
    semanticConnectorKindsForFamily(family).map((kind) =>
      Object.freeze({ kind, role: "connector" as const }),
    ),
  );
}

/**
 * Document-level, read-only contract. The catalog is not a physical component:
 * it enumerates the exact insertable, container and connector kinds allowed in
 * one diagram family. Physical graph elements must resolve to one definition.
 */
export interface FamilyCatalogDefinition {
  readonly family: MermaidFamilyId;
  readonly label: string;
  readonly editModel: EditModel;
  readonly libraryGroup: { readonly id: string; readonly label: string };
  readonly componentKind: string;
  readonly componentKinds: readonly string[];
  readonly allowedKinds: readonly {
    readonly kind: string;
    readonly role: SemanticKindRole;
  }[];
  readonly objectTypes: readonly FamilyObjectTypeSpec[];
  readonly portRuleIds: readonly string[];
  readonly slotIds: readonly string[];
}

export function createFamilyCatalogDefinition(
  spec: FamilyDataSpec,
): FamilyCatalogDefinition {
  const definitions = createFamilyDefinitions(spec);
  const first = definitions[0];
  if (!first)
    throw new Error("FAMILY_INSERTABLE_DEFINITIONS_EMPTY:" + spec.family);
  const allowedKinds = [
    ...definitions.flatMap((definition) => definition.allowedKinds),
    ...connectorKindsForFamily(spec.family),
  ]
    .filter(
      (item, index, list) =>
        list.findIndex(
          (candidate) =>
            candidate.kind === item.kind && candidate.role === item.role,
        ) === index,
    )
    .map((item) => Object.freeze({ ...item }));
  const componentKinds = [
    ...new Set(definitions.map((definition) => definition.kind)),
  ];
  return Object.freeze({
    family: spec.family,
    label: spec.label,
    editModel: spec.editModel,
    libraryGroup: Object.freeze({ ...spec.libraryGroup }),
    componentKind: first.kind,
    componentKinds: Object.freeze(componentKinds),
    allowedKinds: Object.freeze(allowedKinds),
    objectTypes: Object.freeze([...spec.objectTypes]),
    portRuleIds: Object.freeze([
      ...new Set(
        definitions.flatMap((definition) =>
          definition.portRules.map((rule) => rule.id),
        ),
      ),
    ]),
    slotIds: Object.freeze([
      ...new Set(
        definitions.flatMap((definition) =>
          definition.slots.map((slot) => slot.id),
        ),
      ),
    ]),
  });
}

export function defineFamilySpec(spec: FamilyDataSpec): FamilyDataSpec {
  return spec;
}
