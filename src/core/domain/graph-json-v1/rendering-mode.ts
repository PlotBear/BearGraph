import { type RenderingModeV1 } from "./types.js";

export type RenderingModeErrorCode =
  "INVALID_RENDERING_MODE" | "MERMAID_NATIVE_SCENE_REQUIRED";

export class RenderingModeError extends Error {
  readonly code: RenderingModeErrorCode;

  constructor(code: RenderingModeErrorCode) {
    super(code);
    this.name = "RenderingModeError";
    this.code = code;
  }
}

/** Reads explicit intent only. No geometry/config/source-origin heuristics. */
export function readRenderingMode(
  value: unknown,
): RenderingModeV1["mode"] | undefined {
  if (value === undefined) return undefined;
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new RenderingModeError("INVALID_RENDERING_MODE");
  }
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const keys = Reflect.ownKeys(value);
  const version = descriptors.version;
  const mode = descriptors.mode;
  if (
    keys.length !== 2 ||
    !version ||
    !mode ||
    !("value" in version) ||
    !("value" in mode) ||
    !version.enumerable ||
    !mode.enumerable ||
    version.value !== 1 ||
    (mode.value !== "native" && mode.value !== "custom")
  ) {
    throw new RenderingModeError("INVALID_RENDERING_MODE");
  }
  return mode.value;
}

/** Guard automatic custom consumers. Legacy compatibility is not a mode claim. */
export function assertCustomRenderingMode(value: unknown): void {
  if (readRenderingMode(value) === "native") {
    throw new RenderingModeError("MERMAID_NATIVE_SCENE_REQUIRED");
  }
}
