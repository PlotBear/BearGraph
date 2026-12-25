import { type ComponentDefinitionRegistryLike } from "../../domain/graph-json-v1/hierarchy.js";
import { type GraphJsonV1 } from "../../domain/graph-json-v1/types.js";
import { type ValidationIssue as GraphJsonV1Issue } from "../../domain/graph-json-v1/diagnostics.js";

/** A semantic command is data; handlers never receive Mermaid, X6 or renderer state. */
export interface SemanticCommand {
  readonly type: string;
}

export interface SemanticChange {
  readonly type: string;
  readonly componentId: string;
  readonly objectId?: string;
  readonly path: string;
  readonly before: unknown;
  readonly after: unknown;
}

export interface AbortSignalLike {
  readonly aborted: boolean;
}

export interface GraphCommandContext {
  /** Structural component registry used to validate C/D structured root data. */
  readonly componentRegistry?: ComponentDefinitionRegistryLike;
  readonly registry?: GraphCommandRegistry;
  readonly actor: string;
  readonly now: string | (() => string);
  readonly signal?: AbortSignalLike;
}

export interface SemanticCommandDefinition {
  readonly type: string;
  readonly execute: (
    candidate: GraphJsonV1,
    command: SemanticCommand,
    context: GraphCommandContext,
  ) => SemanticChange | null;
}

export interface GraphCommandRegistry {
  get(type: string): SemanticCommandDefinition | undefined;
  list(): readonly SemanticCommandDefinition[];
}

export type GraphTransactionErrorCode =
  | "INVALID_CONTEXT"
  | "ABORTED"
  | "INVALID_DOCUMENT"
  | "UNSUPPORTED_COMMAND"
  | "INVALID_COMMAND"
  | "INVALID_SELECTION"
  | "UNRESOLVED_REFERENCE"
  | "INVALID_DELETE"
  | "INVALID_MOVE"
  | "INVALID_RESIZE"
  | "INVALID_SLOT"
  | "UNKNOWN_PARENT"
  | "PARENT_CYCLE"
  | "UNKNOWN_COMPONENT"
  | "UNKNOWN_OBJECT"
  | "COMMAND_NOT_APPLICABLE"
  | "COMMAND_FAILED"
  | "INVALID_CANDIDATE"
  | "DIAGRAM_TYPE_IMMUTABLE"
  | "ROOT_IDENTITY_IMMUTABLE"
  | "ROOT_DELETE_UNCONFIRMED"
  | "GROUPING_FORBIDDEN"
  | "ROOT_REQUIRED"
  | "ROOT_KIND_FORBIDDEN";

export class GraphTransactionError extends Error {
  readonly code: GraphTransactionErrorCode;
  readonly issues: readonly GraphJsonV1Issue[];

  constructor(
    code: GraphTransactionErrorCode,
    message: string,
    issues: readonly GraphJsonV1Issue[] = [],
  ) {
    super(`${code}: ${message}`);
    this.name = "GraphTransactionError";
    this.code = code;
    this.issues = issues;
  }
}

export interface GraphTransactionResult {
  readonly document: GraphJsonV1;
  readonly diagnostics: readonly GraphJsonV1Issue[];
  readonly changes: readonly SemanticChange[];
}
