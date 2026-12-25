import { type GraphJsonV1 } from "./types.js";
import { type DiagramView } from "../types.js";
import { type ValidationIssue } from "./diagnostics.js";
import { validateGraphJsonV1 } from "./validation.js";

export const GRAPHJSON_UNSUPPORTED_VERSION =
  "GRAPHJSON_UNSUPPORTED_VERSION" as const;

export const GRAPHJSON_INVALID = "GRAPHJSON_INVALID" as const;

export type GraphJsonPersistenceErrorCode =
  typeof GRAPHJSON_UNSUPPORTED_VERSION | typeof GRAPHJSON_INVALID;

/** The complete persisted document payload. View and timestamps remain outside GraphJson. */
export interface PersistedGraphJsonV1 {
  readonly id: string;
  readonly name: string;
  readonly revision: number;
  readonly graphJson: GraphJsonV1;
  readonly view: DiagramView;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export class GraphJsonPersistenceError extends Error {
  readonly code: GraphJsonPersistenceErrorCode;
  readonly issues: readonly ValidationIssue[];

  public constructor(
    code: GraphJsonPersistenceErrorCode,
    issues: readonly ValidationIssue[],
  ) {
    super(
      `${code}: ${issues[0]?.message ?? "GraphJson persistence payload is invalid."}`,
    );
    this.name = "GraphJsonPersistenceError";
    this.code = code;
    this.issues = Object.freeze([...issues]);
  }
}

const ENVELOPE_FIELDS = Object.freeze([
  "id",
  "name",
  "revision",
  "graphJson",
  "view",
  "createdAt",
  "updatedAt",
] as const);

const VIEW_FIELDS = Object.freeze(["zoom", "panX", "panY"] as const);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function pointerToken(value: string): string {
  return value.replaceAll("~", "~0").replaceAll("/", "~1");
}

function issue(
  code: string,
  message: string,
  jsonPointer: string,
): ValidationIssue {
  return { code, severity: "error", message, jsonPointer };
}

function invalid(
  message: string,
  jsonPointer: string,
): GraphJsonPersistenceError {
  return new GraphJsonPersistenceError(GRAPHJSON_INVALID, [
    issue("SCHEMA_VIOLATION", message, jsonPointer),
  ]);
}

function assertExactFields(
  value: Record<string, unknown>,
  required: readonly string[],
  root: string,
): void {
  const allowed = new Set(required);
  for (const field of required) {
    if (!Object.hasOwn(value, field)) {
      throw invalid(
        `Required field "${field}" is missing.`,
        `${root}/${pointerToken(field)}`,
      );
    }
  }
  for (const field of Object.keys(value)) {
    if (!allowed.has(field)) {
      throw invalid(
        `Unknown persisted document field "${field}".`,
        `${root}/${pointerToken(field)}`,
      );
    }
  }
}

function assertNonEmptyText(
  value: unknown,
  pointer: string,
): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw invalid("Value must be a non-empty string.", pointer);
  }
}

function assertTimestamp(
  value: unknown,
  pointer: string,
): asserts value is string {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) {
    throw invalid("Value must be an ISO-compatible timestamp.", pointer);
  }
}

function validateView(value: unknown): void {
  if (!isRecord(value)) throw invalid("View must be an object.", "/view");
  assertExactFields(value, VIEW_FIELDS, "/view");
  for (const field of VIEW_FIELDS) {
    if (typeof value[field] !== "number" || !Number.isFinite(value[field])) {
      throw invalid(`View field "${field}" must be finite.`, `/view/${field}`);
    }
  }
  if ((value.zoom as number) <= 0)
    throw invalid("View zoom must be greater than zero.", "/view/zoom");
}

function graphIssues(
  input: Record<string, unknown>,
): readonly ValidationIssue[] | null {
  const graph = input.graphJson;
  if (!isRecord(graph))
    throw invalid("GraphJson must be an object.", "/graphJson");
  if (!Object.hasOwn(graph, "schemaVersion")) {
    throw invalid(
      "GraphJson field schemaVersion is required.",
      "/graphJson/schemaVersion",
    );
  }
  if (graph.schemaVersion !== 1) {
    throw new GraphJsonPersistenceError(GRAPHJSON_UNSUPPORTED_VERSION, [
      issue(
        GRAPHJSON_UNSUPPORTED_VERSION,
        `GraphJson schemaVersion ${String(graph.schemaVersion)} is unsupported; only version 1 is accepted.`,
        "/graphJson/schemaVersion",
      ),
    ]);
  }
  const result = validateGraphJsonV1(graph);
  if (result.valid) return null;
  return result.issues;
}

function mapGraphIssues(issues: readonly ValidationIssue[]): ValidationIssue[] {
  return issues.map((item) => ({
    ...item,
    jsonPointer: `/graphJson${item.jsonPointer === "/" ? "" : item.jsonPointer}`,
  }));
}

function cloneJson<Value>(value: Value): Value {
  return JSON.parse(JSON.stringify(value)) as Value;
}

/** Reads one persisted document without migration, repair or fallback. */
export function readPersistedGraphJsonV1(input: unknown): PersistedGraphJsonV1 {
  if (!isRecord(input))
    throw invalid("Persisted document must be an object.", "/");
  assertExactFields(input, ENVELOPE_FIELDS, "");
  assertNonEmptyText(input.id, "/id");
  assertNonEmptyText(input.name, "/name");
  if (!Number.isSafeInteger(input.revision) || (input.revision as number) < 0) {
    throw invalid("Revision must be a non-negative safe integer.", "/revision");
  }
  validateView(input.view);
  assertTimestamp(input.createdAt, "/createdAt");
  assertTimestamp(input.updatedAt, "/updatedAt");
  const issues = graphIssues(input);
  if (issues)
    throw new GraphJsonPersistenceError(
      GRAPHJSON_INVALID,
      mapGraphIssues(issues),
    );
  return cloneJson(input) as unknown as PersistedGraphJsonV1;
}

/** Serializes a validated document snapshot. This function never repairs or mutates input. */
export function writePersistedGraphJsonV1(
  input: PersistedGraphJsonV1,
): PersistedGraphJsonV1 {
  return readPersistedGraphJsonV1(input);
}
