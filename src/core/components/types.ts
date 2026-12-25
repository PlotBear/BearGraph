import { type JsonObject } from "../domain/graph-json-v1/types.js";
import { type SemanticKindRole } from "../domain/semantic-kind-roles.js";
import { type ValidationIssue as GraphJsonV1Issue } from "../domain/graph-json-v1/diagnostics.js";

/** The 33 official Mermaid families represented by GraphJson component definitions. */
export type MermaidFamilyId =
  | "flowchart"
  | "swimlanes"
  | "sequence"
  | "class"
  | "state"
  | "er"
  | "journey"
  | "gantt"
  | "pie"
  | "quadrant"
  | "requirement"
  | "usecase"
  | "gitgraph"
  | "c4"
  | "mindmap"
  | "timeline"
  | "zenuml"
  | "sankey"
  | "xychart"
  | "block"
  | "packet"
  | "kanban"
  | "architecture"
  | "radar"
  | "eventmodeling"
  | "treemap"
  | "venn"
  | "ishikawa"
  | "wardley"
  | "cynefin"
  | "treeview"
  | "agentflow"
  | "railroad";

export const MERMAID_FAMILY_IDS = Object.freeze([
  "flowchart",
  "swimlanes",
  "sequence",
  "class",
  "state",
  "er",
  "journey",
  "gantt",
  "pie",
  "quadrant",
  "requirement",
  "usecase",
  "gitgraph",
  "c4",
  "mindmap",
  "timeline",
  "zenuml",
  "sankey",
  "xychart",
  "block",
  "packet",
  "kanban",
  "architecture",
  "radar",
  "eventmodeling",
  "treemap",
  "venn",
  "ishikawa",
  "wardley",
  "cynefin",
  "treeview",
  "agentflow",
  "railroad",
] as const satisfies readonly MermaidFamilyId[]);

const FAMILY_IDS = new Set<string>(MERMAID_FAMILY_IDS);

export function isMermaidFamilyId(value: unknown): value is MermaidFamilyId {
  return typeof value === "string" && FAMILY_IDS.has(value);
}

export type EditModel = "N" | "C" | "D";

export type RepresentationLevel = "E" | "G" | "S";

export interface ComponentLibraryGroup {
  readonly id: string;
  readonly label: string;
}

export interface ComponentKindSelector {
  readonly kind: string;
  readonly version?: number;
  readonly libraryRef?: string;
}

export interface SlotDefinition {
  readonly id: string;
  readonly label?: string;
  readonly accepts: readonly ComponentKindSelector[];
  readonly minChildren?: number;
  readonly maxChildren?: number;
}

export type PortBindingScope = "component" | "object";

export type PortDirection = "in" | "out" | "bidirectional";

/** A declarative port contract. Persisted port instances are validated against these rules. */
export interface PortRule {
  readonly id: string;
  readonly binding: PortBindingScope;
  readonly objectType?: string;
  readonly role?: string;
  readonly direction: PortDirection;
  readonly connectionKinds?: readonly string[];
}

export interface EditorFieldDefinition {
  readonly id: string;
  readonly kind:
    | "text"
    | "number"
    | "color"
    | "boolean"
    | "enum"
    | "date"
    | "reference"
    | "duration";
  readonly label: string;
  readonly required?: boolean;
}

export interface EditorDefinition<TData extends JsonObject = JsonObject> {
  readonly id: string;
  readonly kind:
    | "form"
    | "object-list"
    | "table"
    | "tree"
    | "matrix"
    | "timeline"
    | "custom";
  readonly fields?: readonly EditorFieldDefinition[];
  readonly note?: string;
  readonly createDefault?: (context: { readonly componentId: string }) => TData;
}

export interface SemanticCommandDefinition<
  TData extends JsonObject = JsonObject,
> {
  readonly id: string;
  readonly label: string;
  readonly validate?: (
    data: TData,
    context: SchemaContext,
  ) => readonly GraphJsonV1Issue[];
}

export interface ComponentExportPolicy {
  readonly preferred: RepresentationLevel;
  readonly candidates: readonly RepresentationLevel[];
  readonly visioMasterId?: string;
  readonly notes?: readonly string[];
}

export interface ComponentObjectTypeDefinition {
  readonly objectType: string;
  readonly role: string;
  readonly idField: string;
}

export interface ComponentObjectDefinition {
  readonly types: readonly ComponentObjectTypeDefinition[];
}

export interface SemanticObjectRef {
  readonly componentId: string;
  readonly objectId: string;
  readonly objectType: string;
  readonly role: string;
}

export interface SchemaContext {
  readonly nodeShape?: string;
  readonly componentId?: string;
  readonly objectId?: string;
  readonly jsonPointer?: string;
}

export type ComponentDataValidationResult<TData extends JsonObject> =
  | {
      readonly valid: true;
      readonly value: TData;
      readonly issues: readonly [];
    }
  | { readonly valid: false; readonly issues: readonly GraphJsonV1Issue[] };

export interface ComponentDataSchema<TData extends JsonObject = JsonObject> {
  readonly id: string;
  readonly version: number;
  validate(
    value: unknown,
    context: SchemaContext,
  ): ComponentDataValidationResult<TData>;
  listObjects?(
    value: TData,
    context?: SchemaContext,
  ): readonly SemanticObjectRef[];
}

/** A semantic kind this component is allowed to represent, with its domain-owned role. */
export interface AllowedComponentKind {
  readonly kind: string;
  readonly role: SemanticKindRole;
}

export interface ComponentDefinition<TData extends JsonObject = JsonObject> {
  readonly kind: string;
  readonly version: number;
  readonly semanticFamily: MermaidFamilyId;
  readonly editModel: EditModel;
  /** Closed semantic-kind contract for this component; registration validates it against domain policy. */
  readonly allowedKinds: readonly AllowedComponentKind[];
  readonly libraryGroup: ComponentLibraryGroup;
  readonly dataSchema: ComponentDataSchema<TData>;
  readonly objects?: ComponentObjectDefinition;
  readonly slots: readonly SlotDefinition[];
  readonly portRules: readonly PortRule[];
  readonly editor: EditorDefinition<TData>;
  readonly layoutId: string;
  readonly commands: readonly SemanticCommandDefinition<TData>[];
  readonly exportPolicy: ComponentExportPolicy;
}

export interface ComponentLookup {
  readonly libraryRef: string;
  readonly kind: string;
  readonly version: number;
}

export interface ComponentDefinitionSummary {
  readonly libraryRef: string;
  readonly kind: string;
  readonly version: number;
  readonly semanticFamily: MermaidFamilyId;
  readonly libraryGroup: ComponentLibraryGroup;
}

export interface ComponentDefinitionListFilter {
  readonly libraryRef?: string;
  readonly libraryGroupId?: string;
}

export interface ComponentDefinitionRegistration {
  readonly libraryRef: string;
  readonly kind: string;
  readonly version: number;
  readonly key: string;
  readonly status: "registered" | "unregistered";
  unregister(): boolean;
}

export interface ComponentDefinitionRegistry {
  register<TData extends JsonObject>(
    definition: ComponentDefinition<TData>,
    registration?: { readonly libraryRef?: string },
  ): ComponentDefinitionRegistration;
  get<TData extends JsonObject = JsonObject>(
    lookup: ComponentLookup,
  ): ComponentDefinition<TData> | undefined;
  resolve<TData extends JsonObject = JsonObject>(
    lookup: ComponentLookup,
  ): ComponentDefinition<TData> | undefined;
  list(
    filter?: ComponentDefinitionListFilter,
  ): readonly ComponentDefinitionSummary[];
  listLibraryGroups(): readonly ComponentLibraryGroup[];
}

export interface SchemaJsonPointerIssueOptions {
  readonly objectId?: string;
  readonly connectionId?: string;
}

/** Shared helper for typed family schemas. It reports diagnostics and never repairs input. */
export function validateComponentDataValue<TData extends JsonObject>(
  value: unknown,
  context: SchemaContext,
  check: (
    value: unknown,
    issue: (
      relativePointer: string,
      code: string,
      message: string,
      options?: SchemaJsonPointerIssueOptions,
    ) => void,
  ) => void,
): ComponentDataValidationResult<TData> {
  const issues: GraphJsonV1Issue[] = [];
  const base = context.jsonPointer ?? "";
  const issue = (
    relativePointer: string,
    code: string,
    message: string,
    options: SchemaJsonPointerIssueOptions = {},
  ): void => {
    issues.push(
      Object.freeze({
        code,
        severity: "error",
        message,
        jsonPointer: joinJsonPointer(base, relativePointer),
        ...(context.componentId === undefined
          ? {}
          : { componentId: context.componentId }),
        ...(context.objectId === undefined && options.objectId === undefined
          ? {}
          : { objectId: options.objectId ?? context.objectId }),
        ...(options.connectionId === undefined
          ? {}
          : { connectionId: options.connectionId }),
      }),
    );
  };
  check(value, issue);
  if (issues.length > 0) return { valid: false, issues: Object.freeze(issues) };
  return { valid: true, value: value as TData, issues: [] };
}

export function joinJsonPointer(base: string, relative: string): string {
  if (relative === "") return base === "" ? "/" : base;
  const normalized = relative.startsWith("/") ? relative : `/${relative}`;
  return base === "" ? normalized : `${base}${normalized}`;
}
