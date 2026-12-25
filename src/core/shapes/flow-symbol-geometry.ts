/** Fixed Mermaid 12.2.0, c9b12739: forkJoin/hourglass/lightningBolt/
 * slopedRect/crossedCircle. Runtime geometry only; never persisted GraphJson.
 * Natural handler input and an already-final authored box are distinct APIs.
 */
export type FlowSymbolShape =
  "fork" | "hourglass" | "bolt" | "sl-rect" | "cross-circ";

export interface FlowSymbolBox {
  readonly width: number;
  readonly height: number;
}

export interface FlowSymbolLabelBox extends FlowSymbolBox {
  readonly x?: number;
  readonly y?: number;
  readonly left?: number;
  readonly top?: number;
}

export function flowSymbolSuppressesLabel(shape: FlowSymbolShape): boolean {
  return shape !== "sl-rect";
}

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const nonnegative = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

function options(config?: unknown) {
  const root = record(config),
    flow = record(root.flowchart),
    state = record(root.state);
  // FlowDB: configured padding || 8, with the pinned default of 15.
  const padding = nonnegative(flow.padding) ? flow.padding || 8 : 15;
  const look = flow.look ?? root.look ?? "neo";
  return {
    padding,
    look,
    paddingX: look === "neo" ? 16 : padding,
    paddingY: look === "neo" ? 12 : padding,
    // Pinned effective config defaults state.padding to 8, including Flow fork.
    statePadding: nonnegative(state.padding) ? state.padding : 8,
  };
}

function box(width: number, height: number): void {
  if (![width, height].every((value) => Number.isFinite(value) && value > 0))
    throw new Error("FLOW_SYMBOL_INVALID_BOUNDS");
}

function finite(...values: number[]): void {
  if (!values.every(Number.isFinite))
    throw new Error("FLOW_SYMBOL_INVALID_COORDINATE");
}

/** Exact slopedRect label transform, relative to the final box CENTER.
 * Upstream uses node.padding here even for Neo (not paddingX/paddingY).
 * bbox origin correction is retained for HTML/SVG and explicit author fonts.
 */
export function flowSymbolLabelTranslation(
  shape: FlowSymbolShape,
  width: number,
  height: number,
  bbox: FlowSymbolLabelBox,
  config?: unknown,
): { x: number; y: number } | undefined {
  box(width, height);
  if (flowSymbolSuppressesLabel(shape)) return undefined;
  if (![bbox.width, bbox.height].every(nonnegative))
    throw new Error("FLOW_SYMBOL_INVALID_LABEL");
  const correctionX = (bbox.x ?? 0) - (bbox.left ?? 0),
    correctionY = (bbox.y ?? 0) - (bbox.top ?? 0);
  finite(correctionX, correctionY);
  const padding = options(config).padding;
  return {
    x: -width / 2 + padding - correctionX,
    y: -height / 6 + padding - correctionY,
  };
}

/** Center fixed-size text between the sloped top and bottom at the midline.
 * Body scaling and initial automatic label+padding sizing remain separate. */
export function flowSymbolFinalLabelTranslation(
  shape: FlowSymbolShape,
  width: number,
  height: number,
  bbox: FlowSymbolLabelBox,
  config?: unknown,
): { x: number; y: number } | undefined {
  const natural = flowSymbolLabelTranslation(
    shape,
    width,
    height,
    bbox,
    config,
  );
  if (!natural) return undefined;
  return {
    x: -((bbox.x ?? 0) - (bbox.left ?? 0)) - bbox.width / 2,
    y: height / 12 - ((bbox.y ?? 0) - (bbox.top ?? 0)) - bbox.height / 2,
  };
}
