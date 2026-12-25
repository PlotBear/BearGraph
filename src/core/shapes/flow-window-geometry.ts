/** Mermaid 12.2.0 browser.ts / consoleWindow.ts, light Classic and Neo.
 * Geometry is in author pixels, normalized to the body's top-left. Decorations
 * retain their fixed native sizes on resize; callers convert units afterwards.
 */
export type FlowWindowShape = "browser" | "console";

export interface FlowWindowBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface FlowWindowLabelBox extends FlowWindowBox {
  readonly left?: number;
  readonly top?: number;
}

export interface FlowWindowGeometry {
  readonly body: FlowWindowBox & { readonly rx: number; readonly ry: number };
  readonly bandHeight: number;
  readonly labelCenter: { readonly x: number; readonly y: number };
  readonly separator?: readonly [
    { readonly x: number; readonly y: number },
    { readonly x: number; readonly y: number },
  ];
  readonly dots: readonly {
    readonly cx: number;
    readonly cy: number;
    readonly r: number;
  }[];
  readonly address?: FlowWindowBox & {
    readonly rx: number;
    readonly ry: number;
    readonly opacity: number;
  };
  readonly glyph?: {
    readonly content: ">_";
    readonly x: number;
    readonly baseline: number;
    readonly fontSizePx: 14;
    readonly fontFamily: "monospace";
    readonly fontWeight: 700;
  };
  /** Only the default padding=12 threshold, not an official layout proof:
   * explicit native padding=0 can legally produce a shorter natural height. */
  readonly defaultPaddingMinimumSatisfied: boolean;
}

function shapeBand(shape: FlowWindowShape): number {
  if (shape === "browser") return 18;
  if (shape === "console") return 20;
  throw new Error("FLOW_WINDOW_GEOMETRY: unsupported shape");
}

function nonnegative(value: number): number {
  if (!Number.isFinite(value) || value < 0)
    throw new Error(
      "FLOW_WINDOW_GEOMETRY: finite nonnegative dimension required",
    );
  return value;
}

/** Exact fixed details in final authored bounds. Small manual sizes retain the
 * native constants, possibly overflowing; they are not silently fitted/scaled
 * or claimed to be sizes the native automatic handler could produce.
 */
export function flowWindowGeometry(
  shape: FlowWindowShape,
  width: number,
  height: number,
): FlowWindowGeometry {
  nonnegative(width);
  nonnegative(height);
  const bandHeight = shapeBand(shape),
    common = {
      body: { x: 0, y: 0, width, height, rx: 12, ry: 12 },
      bandHeight,
      labelCenter: { x: width / 2, y: (height + bandHeight) / 2 },
      defaultPaddingMinimumSatisfied: width >= 90 && height >= bandHeight + 24,
    };
  return shape === "browser"
    ? {
        ...common,
        separator: [
          { x: 0, y: 18 },
          { x: width, y: 18 },
        ],
        dots: [0, 1, 2].map((i) => ({ cx: 12 + i * 9, cy: 9, r: 2.5 })),
        address: {
          x: 44,
          y: 4,
          width: Math.max(width - 56, 10),
          height: 10,
          rx: 3,
          ry: 3,
          opacity: 0.6,
        },
      }
    : {
        ...common,
        dots: [],
        glyph: {
          content: ">_",
          x: 12,
          baseline: 16,
          fontSizePx: 14,
          fontFamily: "monospace",
          fontWeight: 700,
        },
      };
}

/** Native label transform in the same normalized top-left coordinate system.
 * x-left/y-top corrections retain real SVG and HTML measurement origins.
 */
export function flowWindowLabelTranslation(
  shape: FlowWindowShape,
  width: number,
  height: number,
  box: FlowWindowLabelBox,
): { x: number; y: number } {
  const { labelCenter } = flowWindowGeometry(shape, width, height);
  nonnegative(box.width);
  nonnegative(box.height);
  if (![box.x, box.y, box.left ?? 0, box.top ?? 0].every(Number.isFinite))
    throw new Error("FLOW_WINDOW_GEOMETRY: finite label origin required");
  return {
    x: labelCenter.x - box.width / 2 - (box.x - (box.left ?? 0)),
    y: labelCenter.y - box.height / 2 - (box.y - (box.top ?? 0)),
  };
}
