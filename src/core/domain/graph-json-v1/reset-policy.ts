import { type JsonValue } from "./types.js";

/** Runtime policy vocabulary, not a persisted provenance envelope or reset permission.
 * A complete family/Inspector inventory and a current native scene are separate gates.
 */
export const RESET_FIELD_CATEGORIES = [
  "content",
  "structure",
  "native-presentation",
  "editor-layout",
  "editor-appearance",
] as const;

export type ResetFieldCategory = (typeof RESET_FIELD_CATEGORIES)[number];

export type ResetValueSource =
  "native" | "editor" | "derived" | "unknown" | "mixed";

export type ResetPolicy =
  "preserve" | "remove-override" | "restore-native" | "recompute";

/** Absence is explicit: undefined/null/default equality must never imply no native value. */
export type ResetValueState =
  | { readonly present: false }
  | { readonly present: true; readonly value: JsonValue };

export interface ResetFieldRule {
  /** Human/audit identity only. This evaluator never interprets it as a writable path. */
  readonly field: string;
  readonly category: ResetFieldCategory;
  readonly policy: ResetPolicy;
  /** Required fields cannot be removed, even if their provenance says editor. */
  readonly required: boolean;
}

/** Captured for one exact current value. Caller must bind it to the owning stable ID.
 * This evidence is not inferred from import origin, editorOnly, offsets or equal defaults.
 */
export interface ResetValueEvidence {
  readonly source: ResetValueSource;
  readonly observed: ResetValueState;
  /** Current native semantic property, not an old source/document/geometry snapshot. */
  readonly nativeBase?: ResetValueState;
}

function validJson(
  value: unknown,
  ancestors = new Set<object>(),
): value is JsonValue {
  if (value === null || typeof value === "string" || typeof value === "boolean")
    return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value !== "object" || ancestors.has(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  if (
    !Array.isArray(value) &&
    prototype !== null &&
    prototype !== Object.prototype
  )
    return false;
  if (Object.getOwnPropertySymbols(value).length > 0) return false;
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      // Holes, extra properties and accessors are not JSON evidence.
      if (Object.keys(value).length !== value.length) return false;
      for (let index = 0; index < value.length; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(
          value,
          String(index),
        );
        if (
          !descriptor ||
          !("value" in descriptor) ||
          !validJson(descriptor.value, ancestors)
        )
          return false;
      }
      return true;
    }
    return Object.getOwnPropertyNames(value).every((key) => {
      const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
      return (
        descriptor.enumerable &&
        "value" in descriptor &&
        validJson(descriptor.value, ancestors)
      );
    });
  } finally {
    ancestors.delete(value);
  }
}

function validState(state: ResetValueState): boolean {
  if (!state || typeof state !== "object") return false;
  const keys = Object.keys(state);
  if (state.present === false)
    return keys.length === 1 && keys[0] === "present";
  return (
    state.present === true &&
    keys.length === 2 &&
    keys.includes("value") &&
    validJson(state.value)
  );
}

function copyJson(value: JsonValue): JsonValue {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return Object.freeze(value.map(copyJson));
  return Object.freeze(
    Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, copyJson(child)]),
    ),
  );
}

function copyState(state: ResetValueState): ResetValueState {
  return state.present
    ? Object.freeze({ present: true, value: copyJson(state.value) })
    : Object.freeze({ present: false });
}

/** Detach observations at the write/capture boundary so in-place mutations cannot
 * change both the current value and its purported historical observation.
 * The caller still supplies provenance; this function does not authenticate it.
 */
export function captureResetValueEvidence(
  source: ResetValueSource,
  observed: ResetValueState,
  nativeBase?: ResetValueState,
): ResetValueEvidence {
  if (
    !["native", "editor", "derived", "unknown", "mixed"].includes(source) ||
    !validState(observed) ||
    (nativeBase !== undefined && !validState(nativeBase))
  ) {
    throw new TypeError("RESET_VALUE_INVALID");
  }
  return Object.freeze({
    source,
    observed: copyState(observed),
    ...(nativeBase === undefined ? {} : { nativeBase: copyState(nativeBase) }),
  });
}
