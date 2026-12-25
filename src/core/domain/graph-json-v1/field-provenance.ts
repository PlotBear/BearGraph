import {
  type FieldProvenanceV1,
  type JsonValue,
  type FieldProvenanceEntryV1,
  type GraphJsonV1,
} from "./types.js";
import {
  type ResetFieldTarget,
  resetFieldTargetKey,
  readResetField,
} from "./reset-field-target.js";
import {
  type ResetValueState,
  RESET_FIELD_CATEGORIES,
  type ResetFieldCategory,
} from "./reset-policy.js";
import { isFlowchartInlineColorEdit } from "./flowchart-styles.js";

export class FieldProvenanceError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.name = "FieldProvenanceError";
    this.code = code;
  }
}

function fail(code = "FIELD_PROVENANCE_INVALID"): never {
  throw new FieldProvenanceError(code);
}

const forbidden = new Set(["__proto__", "prototype", "constructor"]);

const fontIdentity = new Set([
  "fontFamily",
  "fontSizePx",
  "fontSizesPx",
  "fontFiles",
  "fontFilePath",
  "fontMetrics",
  "customFonts",
  "fontFace",
  "fontFaces",
]);

// Only descriptor-validated, deeply frozen JSON can retain a validation result.
// A shallow freeze or a mutable imported envelope must still be read afresh.
const immutableJson = new WeakSet<object>();

const immutableEnvelopes = new WeakMap<object, FieldProvenanceV1>();

const envelopeEntries = new WeakMap<
  FieldProvenanceV1,
  ReadonlyMap<string, FieldProvenanceEntryV1>
>();

/** Inspect descriptors before reading; accessors, symbols, hidden data and cycles
 * are not JSON. Imported declarations remain declarations, not authentication.
 */
function json(
  value: unknown,
  ancestors = new Set<object>(),
): asserts value is JsonValue {
  if (value === null || typeof value === "string" || typeof value === "boolean")
    return;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) fail();
    return;
  }
  if (typeof value !== "object" || ancestors.has(value)) fail();
  if (immutableJson.has(value)) return;
  if (
    !Array.isArray(value) &&
    ![Object.prototype, null].includes(Object.getPrototypeOf(value))
  )
    fail();
  if (Object.getOwnPropertySymbols(value).length) fail();
  ancestors.add(value);
  try {
    const names = Object.getOwnPropertyNames(value).filter(
      (key) => !(Array.isArray(value) && key === "length"),
    );
    if (
      Array.isArray(value) &&
      (names.length !== value.length ||
        names.some((key, index) => key !== String(index)))
    )
      fail();
    let immutable = Object.isFrozen(value);
    for (const key of names) {
      const d = Object.getOwnPropertyDescriptor(value, key)!;
      if (!d.enumerable || !("value" in d) || forbidden.has(key)) fail();
      json(d.value, ancestors);
      if (
        d.value !== null &&
        typeof d.value === "object" &&
        !immutableJson.has(d.value)
      )
        immutable = false;
    }
    if (immutable) immutableJson.add(value);
  } finally {
    ancestors.delete(value);
  }
}

function exact(
  value: unknown,
  required: readonly string[],
  optional: readonly string[] = [],
): asserts value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail();
  const keys = Object.keys(value);
  if (
    required.some((key) => !Object.hasOwn(value, key)) ||
    keys.some((key) => ![...required, ...optional].includes(key))
  )
    fail();
}

function state(value: unknown): asserts value is ResetValueState {
  exact(value, ["present"], ["value"]);
  if (value.present === false) {
    if (Object.hasOwn(value, "value")) fail();
  } else if (value.present !== true || !Object.hasOwn(value, "value")) fail();
}

function freeze<T>(value: T): T {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function detached<T>(value: T): T {
  return freeze(JSON.parse(JSON.stringify(value)) as T);
}

function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const aa = a as Record<string, unknown>,
    bb = b as Record<string, unknown>;
  return (
    Object.keys(aa).length === Object.keys(bb).length &&
    Object.keys(aa).every(
      (key) => Object.hasOwn(bb, key) && equal(aa[key], bb[key]),
    )
  );
}

function noFontIdentity(value: unknown): void {
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (fontIdentity.has(key)) fail();
    noFontIdentity(child);
  }
}

/** Only the closed author-style table may contain its declared typography.
 * Runtime font metrics/resources and arbitrary nested font identities remain
 * forbidden, including under paint or outside the exact document table root. */
function noRuntimeFontIdentity(
  value: ResetValueState | undefined,
  field: ResetFieldTarget,
): void {
  if (
    value?.present &&
    field.scope === "document" &&
    field.path.length === 2 &&
    field.path[0] === "metadata" &&
    field.path[1] === "flowchartStyles" &&
    isFlowchartInlineColorEdit(value.value, value.value)
  )
    return;
  noFontIdentity(value);
}

function target(value: unknown): asserts value is ResetFieldTarget {
  exact(value, ["scope", "path"], ["componentId", "objectId", "connectionId"]);
  const required =
    value.scope === "document"
      ? ["scope", "path"]
      : value.scope === "component"
        ? ["scope", "path", "componentId"]
        : value.scope === "object"
          ? ["scope", "path", "componentId", "objectId"]
          : value.scope === "connection"
            ? ["scope", "path", "connectionId"]
            : fail();
  exact(value, required);
  for (const key of required.filter(
    (key) => key !== "path" && key !== "scope",
  )) {
    if (
      typeof value[key] !== "string" ||
      !(value[key] as string).length ||
      (value[key] as string).length > 256
    )
      fail();
  }
  if (
    !Array.isArray(value.path) ||
    value.path.length === 0 ||
    value.path.length > 32 ||
    value.path.some(
      (key) =>
        typeof key !== "string" ||
        !key ||
        key.length > 256 ||
        forbidden.has(key),
    )
  )
    fail();
  const path = value.path as string[];
  // Protocol identity/ownership cannot be reclassified as presentation. Internal
  // objects must use stable object selectors, never component.data.objects[i].
  if (value.scope === "document") {
    if (!(
      ["page", "theme"].includes(path[0]!) ||
      (path[0] === "metadata" &&
        (["title", "description", "accessibility", "mermaidConfig"].includes(
          path[1]!,
        ) ||
          (path.length === 2 &&
            ["flowchartStyles", "usecaseStyles", "stateStyles"].includes(
              path[1]!,
            ))))
    ))
      fail();
  } else if (value.scope === "component") {
    if (
      !(
        path[0] === "rotation" ||
        (path.length >= 2 &&
          ["bounds", "layout", "style", "data"].includes(path[0]!))
      ) ||
      (path[0] === "data" && ["id", "type", "objects"].includes(path[1]!)) ||
      (path[0] === "layout" && path[1] === "sourceOrigin")
    )
      fail();
  } else if (value.scope === "connection") {
    if (path.length < 2 || !["data", "route", "style"].includes(path[0]!))
      fail();
  } else if (["id", "type"].includes(path[0]!)) fail();
  if (
    !isConfigTarget(value as unknown as ResetFieldTarget) &&
    path.some((key) => fontIdentity.has(key))
  )
    fail();
}

function isConfigTarget(t: ResetFieldTarget): boolean {
  return (
    t.scope === "document" &&
    t.path[0] === "metadata" &&
    t.path[1] === "mermaidConfig"
  );
}

/** Strict shape reader. Missing envelope/entry is unknown. No snapshot, parser
 * cache, runtime font identity, or reset permission. Closed Flow author
 * typography declarations and restricted source config remain author facts.
 */
export function copyFieldProvenance(
  value: unknown,
): FieldProvenanceV1 | undefined {
  if (value === undefined) return undefined;
  if (value !== null && typeof value === "object") {
    const cached = immutableEnvelopes.get(value);
    if (cached) return cached;
  }
  json(value);
  exact(value, ["version", "entries"]);
  if (
    value.version !== 1 ||
    !Array.isArray(value.entries) ||
    value.entries.length > 100_000
  )
    fail();
  interface Trie {
    terminal?: boolean;
    children: Map<string, Trie>;
  }
  const seen = new Map<string, Trie>();
  for (const entry of value.entries) {
    exact(
      entry,
      ["target", "category", "source", "observed"],
      ["nativeBase", "nativeBaseSource"],
    );
    target(entry.target);
    state(entry.observed);
    if (
      !RESET_FIELD_CATEGORIES.includes(entry.category as ResetFieldCategory) ||
      !["native", "editor", "derived", "unknown", "mixed"].includes(
        entry.source as string,
      )
    )
      fail();
    if (
      entry.source === "editor" &&
      !["editor-layout", "editor-appearance"].includes(entry.category as string)
    )
      fail();
    if (Object.hasOwn(entry, "nativeBase")) {
      state(entry.nativeBase);
      if (entry.source !== "editor") fail();
    }
    if (
      Object.hasOwn(entry, "nativeBaseSource") &&
      (entry.source !== "editor" ||
        !["native", "derived"].includes(entry.nativeBaseSource as string) ||
        !entry.nativeBase ||
        (entry.nativeBase as ResetValueState).present !== true)
    )
      fail();
    if (!isConfigTarget(entry.target)) {
      noRuntimeFontIdentity(entry.observed, entry.target);
      noRuntimeFontIdentity(
        entry.nativeBase as ResetValueState | undefined,
        entry.target,
      );
    }
    const ownerKey = resetFieldTargetKey({
      ...entry.target,
      path: [],
    } as ResetFieldTarget);
    let branch = seen.get(ownerKey);
    if (!branch) {
      branch = { children: new Map() };
      seen.set(ownerKey, branch);
    }
    for (const key of entry.target.path) {
      if (branch.terminal) fail("FIELD_PROVENANCE_TARGET_CONFLICT");
      let child = branch.children.get(key);
      if (!child) {
        child = { children: new Map() };
        branch.children.set(key, child);
      }
      branch = child;
    }
    if (branch.terminal || branch.children.size > 0)
      fail("FIELD_PROVENANCE_TARGET_CONFLICT");
    branch.terminal = true;
  }
  const result = detached(value as unknown as FieldProvenanceV1);
  immutableEnvelopes.set(result, result);
  if (immutableJson.has(value)) immutableEnvelopes.set(value, result);
  envelopeEntries.set(
    result,
    new Map(
      result.entries.map((entry) => [resetFieldTargetKey(entry.target), entry]),
    ),
  );
  return result;
}

function setField(
  graph: GraphJsonV1,
  field: ResetFieldTarget,
  value: ResetValueState,
): GraphJsonV1 {
  const read = readResetField(graph, field);
  if (!read.ok) fail(read.code);
  const clone = JSON.parse(JSON.stringify(graph)) as GraphJsonV1;
  let owner: unknown =
    field.scope === "document"
      ? clone
      : field.scope === "connection"
        ? clone.connections.find(
            (connection) => connection.id === field.connectionId,
          )
        : clone.components.find(
            (component) => component.id === field.componentId,
          );
  if (field.scope === "object")
    owner = (
      (owner as GraphJsonV1["components"][number]).data
        .objects as readonly Record<string, JsonValue>[]
    ).find((object) => object.id === field.objectId);
  for (const key of field.path.slice(0, -1))
    owner = (owner as Record<string, unknown>)[key];
  const record = owner as Record<string, unknown>,
    key = field.path.at(-1)!;
  if (value.present)
    record[key] = JSON.parse(JSON.stringify(value.value)) as unknown;
  else delete record[key];
  return clone;
}

/** Input to the sole emitter, never a second persistent document or reset apply.
 * Only explicit editor layers are removed. Missing/stale native bases refuse
 * emission rather than exporting a guessed native property.
 */
export function nativeFieldView(
  graph: GraphJsonV1,
  includes: (target: ResetFieldTarget) => boolean = () => true,
): GraphJsonV1 {
  const envelope = copyFieldProvenance(graph.metadata.fieldProvenance);
  let result = graph;
  for (const entry of envelope?.entries ?? []) {
    if (entry.source !== "editor" || !includes(entry.target)) continue;
    const read = readResetField(graph, entry.target);
    if (!read.ok || !equal(read.state, entry.observed))
      fail("FIELD_PROVENANCE_STALE");
    if (entry.nativeBase === undefined)
      fail("FIELD_PROVENANCE_NATIVE_BASE_UNKNOWN");
    result = setField(result, entry.target, entry.nativeBase);
  }
  return result;
}
