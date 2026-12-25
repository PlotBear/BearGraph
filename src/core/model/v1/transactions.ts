import {
  type SemanticCommand,
  type GraphCommandContext,
  type GraphTransactionResult,
  GraphTransactionError,
} from "./types.js";
import {
  isMermaidFamilyId,
  editModelForFamily,
} from "../../domain/mermaid-families.js";
import { assertGraphJsonV1 } from "../../domain/graph-json-v1/validation.js";
import { type ValidationIssue as GraphJsonV1Issue } from "../../domain/graph-json-v1/diagnostics.js";
import { resolveCommandDefinition } from "./commands.js";
import { type GraphJsonV1 } from "../../domain/graph-json-v1/types.js";

function validateContext(context: GraphCommandContext): void {
  if (
    !context ||
    typeof context.actor !== "string" ||
    context.actor.trim().length === 0
  ) {
    throw new GraphTransactionError(
      "INVALID_CONTEXT",
      "actor must be a non-empty string",
    );
  }
  if (!(typeof context.now === "string" || typeof context.now === "function")) {
    throw new GraphTransactionError(
      "INVALID_CONTEXT",
      "now must be a timestamp or timestamp provider",
    );
  }
  if (
    typeof context.now === "string" &&
    !Number.isFinite(Date.parse(context.now))
  ) {
    throw new GraphTransactionError(
      "INVALID_CONTEXT",
      "now must be a valid timestamp",
    );
  }
  if (context.signal?.aborted)
    throw new GraphTransactionError("ABORTED", "command was cancelled");
}

function cloneDocument(document: GraphJsonV1): GraphJsonV1 {
  const clone = (
    globalThis as typeof globalThis & {
      structuredClone?: <T>(value: T) => T;
    }
  ).structuredClone;
  if (!clone)
    throw new GraphTransactionError(
      "COMMAND_FAILED",
      "structuredClone is unavailable",
    );
  return clone(document);
}

function issuesFrom(error: unknown): readonly GraphJsonV1Issue[] {
  if (
    error &&
    typeof error === "object" &&
    "issues" in error &&
    Array.isArray(error.issues)
  ) {
    return error.issues as readonly GraphJsonV1Issue[];
  }
  return [];
}

function validationOptionsFor(
  document: unknown,
  context: GraphCommandContext,
): { readonly registry?: GraphCommandContext["componentRegistry"] } {
  if (
    typeof document !== "object" ||
    document === null ||
    !("metadata" in document)
  )
    return {};
  const metadata = document.metadata;
  if (
    typeof metadata !== "object" ||
    metadata === null ||
    !("diagramType" in metadata)
  )
    return {};
  const diagramType = metadata.diagramType;
  if (
    !isMermaidFamilyId(diagramType) ||
    editModelForFamily(diagramType) === "N"
  )
    return {};
  return context.componentRegistry === undefined
    ? {}
    : { registry: context.componentRegistry };
}

function rootId(document: GraphJsonV1): string | undefined {
  return document.components
    .filter((component) => component.placement.parentId === null)
    .map((component) => component.id)[0];
}

/** Every committed command keeps the document family and C/D root identity stable. */
export function assertTransactionIdentity(
  before: GraphJsonV1,
  after: GraphJsonV1,
): void {
  if (before.metadata.diagramType !== after.metadata.diagramType) {
    throw new GraphTransactionError(
      "DIAGRAM_TYPE_IMMUTABLE",
      `${before.metadata.diagramType} cannot become ${after.metadata.diagramType}`,
    );
  }
  if (after.id !== before.id) {
    throw new GraphTransactionError(
      "ROOT_IDENTITY_IMMUTABLE",
      `document id ${before.id} cannot become ${after.id}`,
    );
  }
  const editModel = editModelForFamily(before.metadata.diagramType);
  if (editModel === "N") return;
  const beforeRoot = rootId(before);
  const afterRoot = rootId(after);
  if (beforeRoot !== afterRoot) {
    throw new GraphTransactionError(
      "ROOT_IDENTITY_IMMUTABLE",
      `C/D root identity ${String(beforeRoot)} cannot become ${String(afterRoot)}`,
    );
  }
  if (
    after.components.length !== 1 ||
    after.components[0]?.placement.parentId !== null
  ) {
    throw new GraphTransactionError(
      "ROOT_REQUIRED",
      `${before.metadata.diagramType} must keep exactly one top-level root`,
    );
  }
  if (after.connections.length > 0) {
    throw new GraphTransactionError(
      "ROOT_REQUIRED",
      `${before.metadata.diagramType} cannot keep top-level connections`,
    );
  }
  if (after.components[0]!.ports.length > 0) {
    throw new GraphTransactionError(
      "ROOT_REQUIRED",
      `${before.metadata.diagramType} cannot keep top-level ports`,
    );
  }
}

export function executeGraphCommand(
  document: unknown,
  command: SemanticCommand,
  context: GraphCommandContext,
): GraphTransactionResult {
  validateContext(context);
  const validationOptions = validationOptionsFor(document, context);
  try {
    assertGraphJsonV1(document, validationOptions);
  } catch (error) {
    throw new GraphTransactionError(
      "INVALID_DOCUMENT",
      "input document does not satisfy GraphJson v1",
      issuesFrom(error),
    );
  }
  if (
    !command ||
    typeof command !== "object" ||
    typeof command.type !== "string" ||
    command.type.length === 0
  ) {
    throw new GraphTransactionError(
      "INVALID_COMMAND",
      "command.type must be a non-empty string",
    );
  }
  const definition = (() => {
    try {
      return resolveCommandDefinition(command, context);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes("UNSUPPORTED_COMMAND"))
        throw new GraphTransactionError("UNSUPPORTED_COMMAND", command.type);
      throw new GraphTransactionError("INVALID_COMMAND", message);
    }
  })();
  const candidate = cloneDocument(document as GraphJsonV1);
  let change;
  try {
    change = definition.execute(candidate, command, context);
  } catch (error) {
    if (error instanceof GraphTransactionError) throw error;
    const message = error instanceof Error ? error.message : String(error);
    const [code] = message.split(":", 1);
    if (
      code === "UNKNOWN_COMPONENT" ||
      code === "UNKNOWN_OBJECT" ||
      code === "COMMAND_NOT_APPLICABLE"
    ) {
      throw new GraphTransactionError(
        code,
        message.slice(code.length + 1).trim(),
      );
    }
    throw new GraphTransactionError(
      message.startsWith("INVALID_COMMAND")
        ? "INVALID_COMMAND"
        : "COMMAND_FAILED",
      message,
    );
  }
  assertTransactionIdentity(document as GraphJsonV1, candidate);
  try {
    assertGraphJsonV1(candidate, validationOptions);
  } catch (error) {
    throw new GraphTransactionError(
      "INVALID_CANDIDATE",
      "command produced an invalid GraphJson v1 document",
      issuesFrom(error),
    );
  }
  return Object.freeze({
    document: candidate,
    diagnostics: Object.freeze([]),
    changes: Object.freeze(change ? [Object.freeze(change)] : []),
  });
}
