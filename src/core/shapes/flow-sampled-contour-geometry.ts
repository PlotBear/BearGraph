/** Pinned Mermaid 12.2.0 chunk-HAGFOTED.mjs: generateCirclePoints:306,
 * generateArcPoints:629, bowTieRect:672, curvedTrapezoid:1617,
 * halfRoundedRectangle:2289. Runtime geometry only, never persisted vertices.
 * The even sample counts (50/20) and floating endpoint residuals are deliberate.
 */
export type FlowSampledContourShape = "delay" | "curv-trap" | "bow-rect";

export interface FlowSampledPoint {
  readonly x: number;
  readonly y: number;
}

export interface FlowSampledBounds extends FlowSampledPoint {
  readonly width: number;
  readonly height: number;
}

export type FlowSampledCommand =
  | { readonly kind: "move"; readonly x: number; readonly y: number }
  | { readonly kind: "line"; readonly x: number; readonly y: number }
  | { readonly kind: "close" };

export interface FlowSampledContourOptions {
  /** A look, independent from theme. This helper models deterministic Classic/Neo. */
  readonly look?: "classic" | "neo";
  /** Actual handler node.padding, not half-padding. Omitted means zero upstream. */
  readonly padding?: number;
  /** Actual upstream node.width/height inputs, NOT a persisted final box. */
  readonly nodeWidth?: number;
  readonly nodeHeight?: number;
}

export interface FlowSampledContourGeometry {
  readonly shape: FlowSampledContourShape;
  /** Untranslated exact handler points passed to intersect.polygon. */
  readonly sourcePoints: readonly FlowSampledPoint[];
  /** Exact official drawing transform; labelHelper remains at the node origin. */
  readonly paintTranslation: FlowSampledPoint;
  readonly parts: readonly {
    readonly role: "body";
    readonly commands: readonly FlowSampledCommand[];
  }[];
  /** Measured extent of deterministic sampled paint, excludes stroke width. */
  readonly bounds: FlowSampledBounds;
  /** intersect.polygon normalizes raw minX/minY to a box centered on node.x/y.
   * This intentionally differs slightly from translated bow-rect paint bounds. */
  readonly outerBoundary: readonly FlowSampledPoint[];
  readonly label: {
    readonly center: FlowSampledPoint;
    readonly bounds: FlowSampledBounds;
  };
  readonly metrics: {
    readonly nominalWidth: number;
    readonly nominalHeight: number;
    readonly paddingX: number;
    readonly paddingY: number;
    readonly radiusX: number;
    readonly radiusY: number;
    readonly capClearance: number;
    readonly sideClearance: number;
    readonly sagitta: number;
  };
}

export function isFlowSampledContourShape(
  value: unknown,
): value is FlowSampledContourShape {
  return value === "delay" || value === "curv-trap" || value === "bow-rect";
}

function nonnegative(value: number): number {
  if (!Number.isFinite(value) || value < 0)
    throw new Error("FLOW_SAMPLED_CONTOUR_INVALID_SIZE");
  return value;
}

function extent(points: readonly FlowSampledPoint[]): FlowSampledBounds {
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function commands(
  points: readonly FlowSampledPoint[],
): readonly FlowSampledCommand[] {
  return [
    ...points.map((p, i): FlowSampledCommand => ({
      kind: i === 0 ? "move" : "line",
      ...p,
    })),
    { kind: "close" },
  ];
}

/** The upstream helper negates BOTH coordinates. Do not replace with an arc. */
function circlePoints(
  cx: number,
  cy: number,
  radius: number,
  start: number,
  end: number,
): FlowSampledPoint[] {
  const points: FlowSampledPoint[] = [],
    startRad = (start * Math.PI) / 180;
  const step = ((end * Math.PI) / 180 - startRad) / 49;
  for (let i = 0; i < 50; i++) {
    const angle = startRad + i * step;
    points.push({
      x: -(cx + radius * Math.cos(angle)),
      y: -(cy + radius * Math.sin(angle)),
    });
  }
  return points;
}

/** Verbatim equations of the fixed handler's ellipse endpoint sampler. */
function arcPoints(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rx: number,
  ry: number,
  clockwise: boolean,
): FlowSampledPoint[] {
  const midX = (x1 + x2) / 2,
    midY = (y1 + y2) / 2;
  const angle = Math.atan2(y2 - y1, x2 - x1),
    dx = (x2 - x1) / 2,
    dy = (y2 - y1) / 2;
  const distance = Math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2);
  if (distance > 1) throw new Error("FLOW_SAMPLED_CONTOUR_INVALID_ARC");
  const centerDistance = Math.sqrt(1 - distance ** 2);
  const cx =
    midX + centerDistance * ry * Math.sin(angle) * (clockwise ? -1 : 1);
  const cy =
    midY - centerDistance * rx * Math.cos(angle) * (clockwise ? -1 : 1);
  const start = Math.atan2((y1 - cy) / ry, (x1 - cx) / rx);
  const end = Math.atan2((y2 - cy) / ry, (x2 - cx) / rx);
  let range = end - start;
  if (clockwise && range < 0) range += 2 * Math.PI;
  if (!clockwise && range > 0) range -= 2 * Math.PI;
  return Array.from({ length: 20 }, (_, i) => {
    const a = start + (i / 19) * range;
    return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) };
  });
}

export function flowSampledArcSagitta(
  chord: number,
  radiusX: number,
  radiusY: number,
): number {
  const [major, minor] = [nonnegative(radiusX), nonnegative(radiusY)].sort(
    (a, b) => b - a,
  ) as [number, number];
  nonnegative(chord);
  if (major <= 0 || chord > major * 2)
    throw new Error("FLOW_SAMPLED_CONTOUR_INVALID_ARC");
  return minor * (1 - Math.sqrt(1 - (chord / major / 2) ** 2));
}

/** Call after labelHelper-equivalent measurement (including minWidth/wrapping).
 * delay mutates upstream explicit node dimensions before measurement; callers
 * measuring explicit dimensions must use flowSampledContourLabelWidth first.
 * No text metrics are inferred here. Empty bow-rect with zero padding/height
 * is degenerate in upstream and is rejected rather than given a fallback.
 */
export function flowSampledContourNaturalGeometry(
  shape: FlowSampledContourShape,
  label: { readonly width: number; readonly height: number },
  options: FlowSampledContourOptions = {},
): FlowSampledContourGeometry {
  if (!isFlowSampledContourShape(shape))
    throw new Error("FLOW_SAMPLED_CONTOUR_INVALID_SHAPE");
  const lw = nonnegative(label.width),
    lh = nonnegative(label.height),
    padding = nonnegative(options.padding ?? 0);
  const px = options.look === "neo" ? 16 : padding,
    py = options.look === "neo" ? 12 : padding;
  const nw = nonnegative(options.nodeWidth ?? 0),
    nh = nonnegative(options.nodeHeight ?? 0);
  let w: number,
    h: number,
    rx: number,
    ry: number,
    cap = 0,
    side = 0,
    sagitta = 0;
  let points: FlowSampledPoint[],
    translation: FlowSampledPoint = { x: 0, y: 0 };
  if (shape === "bow-rect") {
    h = (nh || lh) + py;
    if (h <= 0) throw new Error("FLOW_SAMPLED_CONTOUR_DEGENERATE_BOW");
    ry = h / 2;
    rx = ry / (2.5 + h / 50);
    sagitta = flowSampledArcSagitta(h, rx, ry);
    const totalWidth = (nw || lw) + px * 2 + sagitta;
    w = totalWidth - sagitta;
    points = [
      { x: w / 2, y: -h / 2 },
      { x: -w / 2, y: -h / 2 },
      ...arcPoints(-w / 2, -h / 2, -w / 2, h / 2, rx, ry, false),
      { x: w / 2, y: h / 2 },
      ...arcPoints(w / 2, h / 2, w / 2, -h / 2, rx, ry, true),
    ];
    translation = { x: rx / 2, y: 0 };
  } else {
    const explicit = nw !== 0 || nh !== 0;
    h =
      shape === "delay"
        ? (explicit ? Math.max(10, nh - py * 2) : Math.max(10, lh)) + py * 2
        : Math.max(5, lh + py * 2, nh);
    rx = ry = h / 2;
    cap = rx - Math.sqrt(Math.max(0, rx ** 2 - (lh / 2) ** 2));
    side = shape === "curv-trap" ? Math.max(h / 4, cap) : cap;
    w =
      shape === "delay"
        ? (explicit ? Math.max(15, nw - px * 2) : Math.max(15, lw) + cap * 2) +
          px * 2
        : Math.max(20, lw + px * 2 + side * 2, (lw + px * 2) * 1.25, nw);
    if (shape === "delay") {
      points = [
        { x: -w / 2, y: -h / 2 },
        { x: w / 2 - rx, y: -h / 2 },
        ...circlePoints(-w / 2 + rx, 0, rx, 90, 270),
        { x: w / 2 - rx, y: h / 2 },
        { x: -w / 2, y: h / 2 },
      ];
    } else {
      const rw = w - rx,
        tw = h / 4;
      points = [
        { x: rw, y: 0 },
        { x: tw, y: 0 },
        { x: 0, y: h / 2 },
        { x: tw, y: h },
        { x: rw, y: h },
        ...circlePoints(-rw, -h / 2, rx, 270, 90),
      ];
      translation = { x: -w / 2, y: -h / 2 };
    }
  }
  const raw = extent(points),
    painted = points.map((p) => ({
      x: p.x + translation.x,
      y: p.y + translation.y,
    }));
  const bounds = extent(painted);
  const outerBoundary = points.map((p) => ({
    x: p.x - raw.x - bounds.width / 2,
    y: p.y - raw.y - bounds.height / 2,
  }));
  return {
    shape,
    sourcePoints: points,
    paintTranslation: translation,
    parts: [{ role: "body", commands: commands(painted) }],
    bounds,
    outerBoundary,
    label: {
      center: { x: 0, y: 0 },
      bounds: { x: -lw / 2, y: -lh / 2, width: lw, height: lh },
    },
    metrics: {
      nominalWidth: w,
      nominalHeight: h,
      paddingX: px,
      paddingY: py,
      radiusX: rx,
      radiusY: ry,
      capClearance: cap,
      sideClearance: side,
      sagitta,
    },
  };
}

/** Same default labelHelper translation for all three handlers; body transform
 * is deliberately not applied to the label. SVG text has its own text anchor. */
export function flowSampledContourLabelTranslation(
  bbox: { readonly width: number; readonly height: number },
  useHtmlLabels = true,
): FlowSampledPoint {
  return {
    x: useHtmlLabels ? -nonnegative(bbox.width) / 2 : 0,
    y: -nonnegative(bbox.height) / 2,
  };
}

export interface FlowSampledContourFinalGeometry {
  readonly parts: FlowSampledContourGeometry["parts"];
  readonly outerBoundary: readonly FlowSampledPoint[];
  readonly bounds: FlowSampledBounds;
  /** Unscaled text remains centered on the mapped official label origin. */
  readonly labelCenter: FlowSampledPoint;
}

function authoredContour(
  shape: FlowSampledContourShape,
  width: number,
  height: number,
) {
  const radius = height / 2;
  const nominalWidth =
    shape === "bow-rect"
      ? Math.max(
          0,
          width - (radius / (2.5 + height / 50)) * Math.cos(Math.PI / 38),
        )
      : width + radius * (1 - Math.cos(Math.PI / 98));
  return flowSampledContourNaturalGeometry(
    shape,
    { width: 0, height: 0 },
    { nodeWidth: nominalWidth, nodeHeight: height },
  );
}

/** An authored final paint box is not upstream node.width. Fit the COMPLETE
 * sampled reference to it, including asymmetrical paint/label origin. Supply
 * the measured natural reference for exact natural-to-resize correspondence.
 * Without one, invert the sampled bbox loss/gain to recover nominal width,
 * then run the exact handler with explicit dimensions and an empty measured
 * label. Natural nondegenerate boxes reproduce their exact original contour.
 * Extremely narrow/flat boxes fit that whole upstream explicit-size contour;
 * this is a documented resize-only policy, never natural size.
 * Whole-contour affine fitting also handles narrow/flat boxes without a new
 * radius clamp, point pruning, ideal arc or rectangle fallback.
 */
export function flowSampledContourFinalGeometry(
  shape: FlowSampledContourShape,
  width: number,
  height: number,
  x = 0,
  y = 0,
  reference?: FlowSampledContourGeometry,
): FlowSampledContourFinalGeometry {
  nonnegative(width);
  nonnegative(height);
  if (width === 0 || height === 0 || !Number.isFinite(x) || !Number.isFinite(y))
    throw new Error("FLOW_SAMPLED_CONTOUR_INVALID_SIZE");
  const source = reference ?? authoredContour(shape, width, height);
  if (source.shape !== shape)
    throw new Error("FLOW_SAMPLED_CONTOUR_REFERENCE_SHAPE");
  const b = source.bounds,
    sx = width / b.width,
    sy = height / b.height;
  const map = (p: FlowSampledPoint): FlowSampledPoint => ({
    x: x + (p.x - b.x) * sx,
    y: y + (p.y - b.y) * sy,
  });
  return {
    bounds: { x, y, width, height },
    parts: source.parts.map((part) => ({
      role: part.role,
      commands: part.commands.map((c) =>
        c.kind === "close" ? c : { kind: c.kind, ...map(c) },
      ),
    })),
    outerBoundary: source.outerBoundary.map((p) => ({
      x: x + width / 2 + p.x * sx,
      y: y + height / 2 + p.y * sy,
    })),
    labelCenter: map(source.label.center),
  };
}

/** Captured label origin relative to the final box center. Unlike a blanket
 * centered label this retains even-sample bbox asymmetry and bow rx/2 paint
 * translation. The original measured text size is never scaled on resize. */
export function flowSampledContourFinalLabelTranslation(
  shape: FlowSampledContourShape,
  width: number,
  height: number,
  bbox: { readonly width: number; readonly height: number },
  useHtmlLabels = true,
  reference?: FlowSampledContourGeometry,
): FlowSampledPoint {
  const center = flowSampledContourFinalGeometry(
    shape,
    width,
    height,
    0,
    0,
    reference,
  ).labelCenter;
  const tr = flowSampledContourLabelTranslation(bbox, useHtmlLabels);
  return { x: center.x - width / 2 + tr.x, y: center.y - height / 2 + tr.y };
}
