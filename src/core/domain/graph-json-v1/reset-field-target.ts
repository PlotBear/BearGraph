import { type GraphJsonV1, type JsonValue } from "./types.js";
import {
  type ResetValueState,
  captureResetValueEvidence,
} from "./reset-policy.js";

/** Stable owner selectors; array indices are deliberately not field identities. */
export type ResetFieldTarget =
  | { readonly scope: "document"; readonly path: readonly string[] }
  | {
      readonly scope: "component";
      readonly componentId: string;
      readonly path: readonly string[];
    }
  | {
      readonly scope: "connection";
      readonly connectionId: string;
      readonly path: readonly string[];
    }
  | {
      readonly scope: "object";
      readonly componentId: string;
      readonly objectId: string;
      readonly path: readonly string[];
    };

export type ResetTargetIssue =
  | "RESET_TARGET_INVALID"
  | "RESET_TARGET_MISSING"
  | "RESET_TARGET_AMBIGUOUS"
  | "RESET_EVIDENCE_TARGET_MISMATCH"
  | "RESET_EVIDENCE_DOCUMENT_STALE";

export type ResetFieldRead =
  | {
      readonly ok: true;
      readonly field: string;
      readonly state: ResetValueState;
    }
  | {
      readonly ok: false;
      readonly field: string;
      readonly code: ResetTargetIssue;
    };

/** JSON tuple encoding prevents IDs containing slashes/colons from aliasing another owner. */
export function resetFieldTargetKey(target: ResetFieldTarget): string {
  switch (target.scope) {
    case "document":
      return JSON.stringify(["document", target.path]);
    case "component":
      return JSON.stringify(["component", target.componentId, target.path]);
    case "connection":
      return JSON.stringify(["connection", target.connectionId, target.path]);
    case "object":
      return JSON.stringify([
        "object",
        target.componentId,
        target.objectId,
        target.path,
      ]);
    default:
      return JSON.stringify(["invalid-target"]);
  }
}

/** Resolve only an own-property leaf on a stable owner. Missing optional leaves
 * are known absence; a missing ancestor/owner is a stale/invalid selector.
 */
export function readResetField(
  graph: GraphJsonV1,
  target: ResetFieldTarget,
): ResetFieldRead {
  const field = resetFieldTargetKey(target);
  const fail = (code: ResetTargetIssue): ResetFieldRead =>
    Object.freeze({ ok: false, field, code });
  if (
    !Array.isArray(target.path) ||
    target.path.length === 0 ||
    target.path.some(
      (token) =>
        typeof token !== "string" ||
        !token ||
        ["__proto__", "prototype", "constructor"].includes(token),
    )
  ) {
    return fail("RESET_TARGET_INVALID");
  }
  let owner: unknown;
  switch (target.scope) {
    case "document":
      if (["components", "connections"].includes(target.path[0]!))
        return fail("RESET_TARGET_INVALID");
      owner = graph;
      break;
    case "component":
    case "object": {
      if (typeof target.componentId !== "string" || !target.componentId)
        return fail("RESET_TARGET_INVALID");
      const matches = graph.components.filter(
        (component) => component.id === target.componentId,
      );
      if (matches.length !== 1)
        return fail(
          matches.length === 0
            ? "RESET_TARGET_MISSING"
            : "RESET_TARGET_AMBIGUOUS",
        );
      owner = matches[0]!;
      if (target.scope === "object") {
        if (typeof target.objectId !== "string" || !target.objectId)
          return fail("RESET_TARGET_INVALID");
        const objects = matches[0]!.data.objects;
        if (!Array.isArray(objects)) return fail("RESET_TARGET_MISSING");
        const selected = objects.filter(
          (object) =>
            object &&
            typeof object === "object" &&
            !Array.isArray(object) &&
            object.id === target.objectId,
        );
        if (selected.length !== 1)
          return fail(
            selected.length === 0
              ? "RESET_TARGET_MISSING"
              : "RESET_TARGET_AMBIGUOUS",
          );
        owner = selected[0];
      }
      break;
    }
    case "connection": {
      if (typeof target.connectionId !== "string" || !target.connectionId)
        return fail("RESET_TARGET_INVALID");
      const matches = graph.connections.filter(
        (connection) => connection.id === target.connectionId,
      );
      if (matches.length !== 1)
        return fail(
          matches.length === 0
            ? "RESET_TARGET_MISSING"
            : "RESET_TARGET_AMBIGUOUS",
        );
      owner = matches[0]!;
      break;
    }
    default:
      return fail("RESET_TARGET_INVALID");
  }
  for (const [index, token] of target.path.entries()) {
    if (!owner || typeof owner !== "object" || Array.isArray(owner))
      return fail("RESET_TARGET_INVALID");
    const descriptor = Object.getOwnPropertyDescriptor(owner, token);
    if (!descriptor) {
      if (index !== target.path.length - 1) return fail("RESET_TARGET_MISSING");
      return Object.freeze({
        ok: true,
        field,
        state: Object.freeze({ present: false }),
      });
    }
    if (!("value" in descriptor) || !descriptor.enumerable)
      return fail("RESET_TARGET_INVALID");
    owner = descriptor.value;
  }
  // Capture validates finite JSON and detaches mutable objects from GraphJson.
  try {
    const state = captureResetValueEvidence("unknown", {
      present: true,
      value: owner as JsonValue,
    }).observed;
    return Object.freeze({ ok: true, field, state });
  } catch {
    return fail("RESET_TARGET_INVALID");
  }
}
