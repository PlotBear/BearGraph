import { type GraphJsonV1 } from "../domain/graph-json-v1/types.js";
import { type ValidationIssue as GraphJsonV1Issue } from "../domain/graph-json-v1/diagnostics.js";
import {
  RENDERER_ACCEPTED_SCHEMA_VERSIONS,
  RENDERER_COMPONENT_RESOLVER_PROTOCOL_VERSION,
} from "./types.js";
import { validateGraphJsonV1 } from "../domain/graph-json-v1/validation.js";

export const RENDERER_PROTOCOL_VERSION =
  RENDERER_COMPONENT_RESOLVER_PROTOCOL_VERSION;

export interface RendererProtocolDescriptor {
  readonly version: typeof RENDERER_PROTOCOL_VERSION;
  readonly acceptedSchemaVersions: typeof RENDERER_ACCEPTED_SCHEMA_VERSIONS;
}

export type RendererProtocolResult =
  | {
      readonly valid: true;
      readonly value: GraphJsonV1;
      readonly issues: readonly [];
    }
  | { readonly valid: false; readonly issues: readonly GraphJsonV1Issue[] };

export class RendererProtocolError extends Error {
  readonly code: string;
  readonly issues: readonly GraphJsonV1Issue[];

  constructor(issues: readonly GraphJsonV1Issue[]) {
    const frozen = Object.freeze(
      issues.map((issue) => Object.freeze({ ...issue })),
    );
    const primary = frozen[0];
    super(
      `${primary?.code ?? "INVALID_PROTOCOL_DOCUMENT"}: ${primary?.message ?? "Renderer protocol validation failed."}`,
    );
    this.name = "RendererProtocolError";
    this.code = primary?.code ?? "INVALID_PROTOCOL_DOCUMENT";
    this.issues = frozen;
  }
}

export function createRendererProtocol(): RendererProtocolDescriptor {
  return Object.freeze({
    version: RENDERER_PROTOCOL_VERSION,
    acceptedSchemaVersions: RENDERER_ACCEPTED_SCHEMA_VERSIONS,
  });
}

export function isSupportedGraphJsonSchemaVersion(value: unknown): boolean {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    (RENDERER_ACCEPTED_SCHEMA_VERSIONS as readonly number[]).includes(value)
  );
}

function protocolIssue(
  code: string,
  message: string,
  jsonPointer: string,
): GraphJsonV1Issue {
  return Object.freeze({
    code,
    severity: "error" as const,
    message,
    jsonPointer,
  });
}

export function validateRendererProtocol(
  input: unknown,
): RendererProtocolResult {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return {
      valid: false,
      issues: Object.freeze([
        protocolIssue(
          "INVALID_PROTOCOL_DOCUMENT",
          "GraphJson protocol document must be an object.",
          "/",
        ),
      ]),
    };
  }
  const record = input as Record<string, unknown>;
  if (!isSupportedGraphJsonSchemaVersion(record.schemaVersion)) {
    return {
      valid: false,
      issues: Object.freeze([
        protocolIssue(
          "UNSUPPORTED_SCHEMA_VERSION",
          `Renderer accepts GraphJson schema versions ${RENDERER_ACCEPTED_SCHEMA_VERSIONS.join(", ")}, not ${String(record.schemaVersion)}.`,
          "/schemaVersion",
        ),
      ]),
    };
  }
  const validation = validateGraphJsonV1(input);
  if (!validation.valid)
    return { valid: false, issues: Object.freeze([...validation.issues]) };
  return { valid: true, value: validation.value, issues: [] };
}

export function assertRendererProtocol(
  input: unknown,
): asserts input is GraphJsonV1 {
  const result = validateRendererProtocol(input);
  if (!result.valid) throw new RendererProtocolError(result.issues);
}
