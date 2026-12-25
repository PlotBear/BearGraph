/** Pinned Mermaid 12.2.0/c9b12739 ordinary detail rectangles.
 * These are final-box runtime parts, never a second persisted representation.
 * Natural/import sizing is separate from saved or manually resized bounds.
 */
export type FlowDetailRectangleShape =
  "datastore" | "div-rect" | "win-pane" | "tag-rect";

export type FlowDetailRectangleCommand =
  | { readonly kind: "move"; readonly x: number; readonly y: number }
  | { readonly kind: "line"; readonly x: number; readonly y: number }
  | { readonly kind: "close" };

export type FlowDetailRectanglePart =
  | {
      readonly kind: "rect";
      readonly role: "body";
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
      readonly dashArray: readonly number[];
    }
  | {
      readonly kind: "path";
      readonly role: "body" | "tag";
      readonly commands: readonly FlowDetailRectangleCommand[];
      readonly open?: true;
    };

export function isFlowDetailRectangleShape(
  shape: unknown,
): shape is FlowDetailRectangleShape {
  return (
    shape === "datastore" ||
    shape === "div-rect" ||
    shape === "win-pane" ||
    shape === "tag-rect"
  );
}

function bounds(width: number, height: number): void {
  if (![width, height].every((value) => Number.isFinite(value) && value > 0))
    throw new Error("FLOW_DETAIL_RECTANGLE_INVALID_BOUNDS");
}

/** Typed commands are consumed directly by shared vectors; SVG consumers use
 * this formatter rather than parsing a second geometry representation. */
export function flowDetailRectanglePath(
  part: Extract<FlowDetailRectanglePart, { kind: "path" }>,
): string {
  return part.commands
    .map((command) =>
      command.kind === "close"
        ? "Z"
        : `${command.kind === "move" ? "M" : "L"}${command.x},${command.y}`,
    )
    .join(" ");
}

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

function options(config?: unknown) {
  const root = record(config),
    flow = record(root.flowchart);
  const look = flow.look ?? root.look ?? "neo";
  const configured = flow.padding;
  // Pinned FlowDB sets padding to configured padding || 8 (default 15).
  const padding =
    typeof configured === "number" &&
    Number.isFinite(configured) &&
    configured >= 0
      ? configured || 8
      : 15;
  return { padding, neo: look === "neo" };
}

/** Exact upstream label origin relative to the authored outer center. The
 * divider uses natural label h and node.padding, including under Neo; resizing
 * the box does not synthesize a new labelHelper measurement. */
export function flowDetailRectangleLabelTranslation(
  shape: FlowDetailRectangleShape,
  bbox: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly left?: number;
    readonly top?: number;
  },
  config?: unknown,
  useHtmlLabels = true,
): { x: number; y: number } {
  const correctionX = bbox.x - (bbox.left ?? 0),
    correctionY = bbox.y - (bbox.top ?? 0);
  if (shape === "div-rect") {
    const { padding, neo } = options(config),
      w = bbox.width + (neo ? 16 : padding),
      h = bbox.height + (neo ? 16 : padding);
    return {
      x: -w / 2 + padding / 2 - correctionX,
      y: -0.4 * h + padding / 2 - correctionY,
    };
  }
  if (shape === "win-pane")
    return {
      x: -bbox.width / 2 + 5 - correctionX,
      y: -bbox.height / 2 + 5 - correctionY,
    };
  // datastore/taggedRect leave labelHelper's default transform intact.
  return { x: useHtmlLabels ? -bbox.width / 2 : 0, y: -bbox.height / 2 };
}

/** Final author bounds: the divided rectangle's label belongs below its seam.
 * Natural label+padding arithmetic is only appropriate during initial sizing. */
export function flowDetailRectangleFinalLabelTranslation(
  shape: FlowDetailRectangleShape,
  width: number,
  height: number,
  bbox: Parameters<typeof flowDetailRectangleLabelTranslation>[1],
  config?: unknown,
  useHtmlLabels = true,
): { x: number; y: number } {
  bounds(width, height);
  if (shape !== "div-rect")
    return flowDetailRectangleLabelTranslation(
      shape,
      bbox,
      config,
      useHtmlLabels,
    );
  return {
    x: -(bbox.x - (bbox.left ?? 0)) - bbox.width / 2,
    y: height / 12 - (bbox.y - (bbox.top ?? 0)) - bbox.height / 2,
  };
}
