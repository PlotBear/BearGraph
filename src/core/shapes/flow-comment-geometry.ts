/** Mermaid 12.2.0 flowchart curlyBraceLeft/Right/curlyBraces and bang.
 * Natural geometry requires labelHelper's measured bbox. Saved bounds are an
 * explicit affine projection; they are never treated as label measurements.
 * This module does not implement rough/hand-drawn stochastic paths.
 */
export type FlowCommentShape = "brace" | "brace-r" | "braces" | "bang";

export interface FlowCommentPoint {
  readonly x: number;
  readonly y: number;
}

export interface FlowCommentBounds extends FlowCommentPoint {
  readonly width: number;
  readonly height: number;
}

export interface FlowCommentLabelBox extends FlowCommentBounds {
  readonly left?: number;
  readonly top?: number;
}

export interface FlowCommentInput {
  readonly bbox: FlowCommentLabelBox;
  readonly padding?: number;
  readonly look?: "classic" | "neo";
}

export type FlowCommentCommand =
  | { readonly kind: "move" | "line"; readonly x: number; readonly y: number }
  | {
      readonly kind: "arc";
      readonly rx: number;
      readonly ry: number;
      readonly rotation: number;
      readonly largeArc: false;
      readonly sweep: false;
      readonly x: number;
      readonly y: number;
    }
  | { readonly kind: "close" };

export interface FlowCommentCurve {
  readonly name: "left" | "right" | "body";
  readonly open: boolean;
  readonly commands: readonly FlowCommentCommand[];
}

export interface FlowCommentArc {
  readonly x0: number;
  readonly y0: number;
  readonly x: number;
  readonly y: number;
  readonly inputRadius: number;
  readonly rx: number;
  readonly ry: number;
  readonly rotation: number;
  readonly cx: number;
  readonly cy: number;
  readonly start: number;
  readonly delta: number;
  readonly line: boolean;
}

export interface FlowCommentGeometry {
  readonly shape: FlowCommentShape;
  readonly contentWidth: number;
  readonly contentHeight: number;
  readonly radius: number;
  /** Width/height returned by updateNodeBounds, centered on the router node. */
  readonly nodeBounds: FlowCommentBounds;
  /** Actual painted/invisible shape bbox after the handler's group transform. */
  readonly paintBounds: FlowCommentBounds;
  readonly groupTranslation: FlowCommentPoint;
  readonly curves: readonly FlowCommentCurve[];
  /** Exact untransformed rectPoints passed to official intersect.polygon. */
  readonly rawAttachmentPoints: readonly FlowCommentPoint[];
  /** Official min-coordinate normalization, independent of visible strokes. */
  readonly attachmentPoints: readonly FlowCommentPoint[];
  readonly attachmentKind: "polygon" | "rect";
  readonly labelTransform: FlowCommentPoint;
  readonly labelBounds: FlowCommentBounds;
  readonly arcs: readonly FlowCommentArc[];
}

export interface FlowCommentProjection {
  readonly bounds: FlowCommentBounds;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly curves: readonly FlowCommentCurve[];
  readonly attachmentKind: "polygon" | "rect";
  readonly attachmentPoints: readonly FlowCommentPoint[];
  readonly paintAttachmentPoints: readonly FlowCommentPoint[];
  readonly labelBounds: FlowCommentBounds;
}

const TAU = 2 * Math.PI;

const fail: (message: string) => never = (message: string): never => {
  throw new Error(`FLOW_COMMENT_GEOMETRY: ${message}`);
};

function finite(value: number, label: string): number {
  if (!Number.isFinite(value)) fail(`${label} must be finite`);
  return value;
}

function dimension(value: number, label: string, positive = false): number {
  finite(value, label);
  if (positive ? value <= 0 : value < 0)
    fail(`${label} must be ${positive ? "positive" : "non-negative"}`);
  return value;
}

export function canonicalFlowCommentShape(
  shape: unknown,
): FlowCommentShape | undefined {
  return shape === "comment" || shape === "brace-l"
    ? "brace"
    : shape === "brace" ||
        shape === "brace-r" ||
        shape === "braces" ||
        shape === "bang"
      ? shape
      : undefined;
}

function bounds(points: readonly FlowCommentPoint[]): FlowCommentBounds {
  const x = Math.min(...points.map((p) => p.x)),
    y = Math.min(...points.map((p) => p.y));
  return {
    x,
    y,
    width: Math.max(...points.map((p) => p.x)) - x,
    height: Math.max(...points.map((p) => p.y)) - y,
  };
}

function circle(
  cx: number,
  cy: number,
  r: number,
  n: number,
  start: number,
  end: number,
  sign: 1 | -1,
): FlowCommentPoint[] {
  return Array.from({ length: n }, (_, i) => {
    const angle = ((start + ((end - start) * i) / (n - 1)) * Math.PI) / 180;
    return {
      x: sign * (cx + r * Math.cos(angle)),
      y: sign * (cy + r * Math.sin(angle)),
    };
  });
}

function curve(
  name: FlowCommentCurve["name"],
  points: readonly FlowCommentPoint[],
): FlowCommentCurve {
  return {
    name,
    open: true,
    commands: points.map((p, i) => ({
      kind: i ? ("line" as const) : ("move" as const),
      ...p,
    })),
  };
}

function left(w: number, h: number, r: number): FlowCommentPoint[] {
  return [
    ...circle(w / 2, -h / 2, r, 30, -90, 0, -1),
    { x: -w / 2 - r, y: r },
    ...circle(w / 2 + 2 * r, -r, r, 20, -180, -270, -1),
    ...circle(w / 2 + 2 * r, r, r, 20, -90, -180, -1),
    { x: -w / 2 - r, y: -h / 2 },
    ...circle(w / 2, h / 2, r, 20, 0, 90, -1),
  ];
}

function right(w: number, h: number, r: number): FlowCommentPoint[] {
  return [
    ...circle(w / 2, -h / 2, r, 20, -90, 0, 1),
    { x: w / 2 + r, y: -r },
    ...circle(w / 2 + 2 * r, -r, r, 20, -180, -270, 1),
    ...circle(w / 2 + 2 * r, r, r, 20, -90, -180, 1),
    { x: w / 2 + r, y: h / 2 },
    ...circle(w / 2, h / 2, r, 20, 0, 90, 1),
  ];
}

function bothRight(w: number, h: number, r: number): FlowCommentPoint[] {
  return [
    ...circle(-w / 2 + 1.5 * r, -h / 2, r, 20, -90, -180, -1),
    { x: w / 2 - r / 2, y: r },
    ...circle(-w / 2 - r / 2, -r, r, 20, 0, 90, -1),
    ...circle(-w / 2 - r / 2, r, r, 20, -90, 0, -1),
    { x: w / 2 - r / 2, y: -r },
    ...circle(-w / 2 + 1.5 * r, h / 2, r, 30, -180, -270, -1),
  ];
}

function braceAttachment(
  shape: Exclude<FlowCommentShape, "bang">,
  w: number,
  h: number,
  r: number,
): FlowCommentPoint[] {
  if (shape === "brace-r")
    return [
      { x: -w / 2, y: -h / 2 - r },
      { x: w / 2, y: -h / 2 - r },
      ...circle(w / 2, -h / 2, r, 20, -90, 0, 1),
      { x: w / 2 + r, y: -r },
      ...circle(w / 2 + 2 * r, -r, r, 20, -180, -270, 1),
      ...circle(w / 2 + 2 * r, r, r, 20, -90, -180, 1),
      { x: w / 2 + r, y: h / 2 },
      ...circle(w / 2, h / 2, r, 20, 0, 90, 1),
      { x: w / 2, y: h / 2 + r },
      { x: -w / 2, y: h / 2 + r },
    ];
  const middle = shape === "brace" ? w * 0.1 : 2 * r;
  const points = [
    { x: w / 2, y: -h / 2 - r },
    { x: -w / 2, y: -h / 2 - r },
    ...circle(w / 2, -h / 2, r, 20, -90, 0, -1),
    { x: -w / 2 - r, y: -r },
    ...circle(w / 2 + middle, -r, r, 20, -180, -270, -1),
    ...circle(w / 2 + middle, r, r, 20, -90, -180, -1),
    { x: -w / 2 - r, y: h / 2 },
    ...circle(w / 2, h / 2, r, 20, 0, 90, -1),
    { x: -w / 2, y: h / 2 + r },
  ];
  return shape === "brace"
    ? [...points, { x: w / 2, y: h / 2 + r }]
    : [...points, { x: w / 2 - 1.5 * r, y: h / 2 + r }, ...bothRight(w, h, r)];
}

/** SVG endpoint-to-center conversion, flags largeArc=0/sweep=0. Zero radii
 * deliberately remain straight SVG arcs, including the empty-label bang. */
function resolveArc(
  x0: number,
  y0: number,
  x: number,
  y: number,
  radius: number,
): FlowCommentArc {
  if (radius === 0 || (x0 === x && y0 === y))
    return {
      x0,
      y0,
      x,
      y,
      inputRadius: radius,
      rx: radius,
      ry: radius,
      rotation: 1,
      cx: (x0 + x) / 2,
      cy: (y0 + y) / 2,
      start: 0,
      delta: 0,
      line: true,
    };
  const phi = Math.PI / 180,
    c = Math.cos(phi),
    s = Math.sin(phi);
  const px = (c * (x0 - x)) / 2 + (s * (y0 - y)) / 2,
    py = (-s * (x0 - x)) / 2 + (c * (y0 - y)) / 2;
  const correction = Math.max(1, Math.hypot(px, py) / radius),
    r = radius * correction;
  const ratio = (r * r - px * px - py * py) / (px * px + py * py);
  const factor = correction > 1 ? 0 : -Math.sqrt(Math.max(0, ratio));
  const qx = factor * py,
    qy = -factor * px;
  const cx = c * qx - s * qy + (x0 + x) / 2,
    cy = s * qx + c * qy + (y0 + y) / 2;
  const start = Math.atan2((py - qy) / r, (px - qx) / r),
    end = Math.atan2((-py - qy) / r, (-px - qx) / r);
  const delta = -((((start - end) % TAU) + TAU) % TAU);
  return {
    x0,
    y0,
    x,
    y,
    inputRadius: radius,
    rx: r,
    ry: r,
    rotation: 1,
    cx,
    cy,
    start,
    delta,
    line: false,
  };
}

export function flowCommentArcPoint(
  arc: FlowCommentArc,
  angle: number,
): FlowCommentPoint {
  const phi = (arc.rotation * Math.PI) / 180;
  return {
    x:
      arc.cx +
      arc.rx * Math.cos(angle) * Math.cos(phi) -
      arc.ry * Math.sin(angle) * Math.sin(phi),
    y:
      arc.cy +
      arc.rx * Math.cos(angle) * Math.sin(phi) +
      arc.ry * Math.sin(angle) * Math.cos(phi),
  };
}

function arcPoints(arcs: readonly FlowCommentArc[]): FlowCommentPoint[] {
  const points: FlowCommentPoint[] = [{ x: 0, y: 0 }];
  for (const a of arcs) {
    points.push({ x: a.x0, y: a.y0 }, { x: a.x, y: a.y });
    if (a.line) continue;
    const phi = (a.rotation * Math.PI) / 180;
    const tx = Math.atan2(-a.ry * Math.sin(phi), a.rx * Math.cos(phi)),
      ty = Math.atan2(a.ry * Math.cos(phi), a.rx * Math.sin(phi));
    for (const angle of [tx, tx + Math.PI, ty, ty + Math.PI]) {
      if ((((a.start - angle) % TAU) + TAU) % TAU <= -a.delta + 1e-12)
        points.push(flowCommentArcPoint(a, angle));
    }
  }
  return points;
}

export function createFlowCommentGeometry(
  shapeInput: string,
  input: FlowCommentInput,
): FlowCommentGeometry {
  const shape = canonicalFlowCommentShape(shapeInput);
  if (!shape) fail("unsupported shape");
  if (!input?.bbox) fail("measured label bbox is required");
  const b = input.bbox,
    padding = dimension(input.padding ?? 0, "padding");
  if (
    input.look !== undefined &&
    input.look !== "classic" &&
    input.look !== "neo"
  )
    fail("unsupported look");
  for (const key of ["x", "y", "width", "height"] as const)
    finite(b[key], `bbox.${key}`);
  dimension(b.width, "bbox.width");
  dimension(b.height, "bbox.height");
  if ((b.left === undefined) !== (b.top === undefined))
    fail("bbox.left/top must be paired");
  if (b.left !== undefined) {
    finite(b.left, "bbox.left");
    finite(b.top!, "bbox.top");
  }
  const localX = b.x - (b.left ?? 0),
    localY = b.y - (b.top ?? 0);
  if (shape === "bang") {
    const w = b.width + 5 * padding,
      h = b.height + 4 * padding,
      r = 0.15 * w;
    const W = Math.max(w, b.width + 20),
      H = Math.max(h, b.height + 20);
    const specs = [
      [1, 0.25, -0.1],
      [1, 0.25, 0],
      [1, 0.25, 0],
      [1, 0.25, 0.1],
      [1, 0.15, 0.33],
      [0.8, 0, 0.34],
      [1, -0.15, 0.33],
      [1, -0.25, 0.15],
      [1, -0.25, 0],
      [1, -0.25, 0],
      [1, -0.25, -0.15],
      [1, -0.1, -0.33],
      [0.8, 0, -0.34],
      [1, 0.1, -0.33],
    ];
    let x = 0,
      y = 0;
    const arcs = specs.map(([scale, dx, dy]) => {
      const a = resolveArc(x, y, x + dx! * W, y + dy! * H, scale! * r);
      x = a.x;
      y = a.y;
      return a;
    });
    const rawBounds = bounds(arcPoints(arcs)),
      translation = { x: -W / 2, y: -H / 2 };
    const nodeBounds = {
      x: -rawBounds.width / 2,
      y: -rawBounds.height / 2,
      width: rawBounds.width,
      height: rawBounds.height,
    };
    const labelTransform = { x: -b.width / 2, y: -b.height / 2 };
    return {
      shape,
      contentWidth: w,
      contentHeight: h,
      radius: r,
      nodeBounds,
      paintBounds: {
        ...rawBounds,
        x: rawBounds.x + translation.x,
        y: rawBounds.y + translation.y,
      },
      groupTranslation: translation,
      curves: [
        {
          name: "body",
          open: false,
          commands: [
            { kind: "move", x: 0, y: 0 },
            ...arcs.map((a) => ({
              kind: "arc" as const,
              rx: a.inputRadius,
              ry: a.inputRadius,
              rotation: 1,
              largeArc: false as const,
              sweep: false as const,
              x: a.x,
              y: a.y,
            })),
            { kind: "line", x: 0, y },
            { kind: "line", x: 0, y: 0 },
            { kind: "close" },
          ],
        },
      ],
      attachmentKind: "rect",
      rawAttachmentPoints: [],
      attachmentPoints: [
        { x: nodeBounds.x, y: nodeBounds.y },
        { x: -nodeBounds.x, y: nodeBounds.y },
        { x: -nodeBounds.x, y: -nodeBounds.y },
        { x: nodeBounds.x, y: -nodeBounds.y },
      ],
      labelTransform,
      labelBounds: {
        x: labelTransform.x + localX,
        y: labelTransform.y + localY,
        width: b.width,
        height: b.height,
      },
      arcs,
    };
  }
  const px = input.look === "neo" ? 18 : padding,
    py = input.look === "neo" ? 12 : padding;
  const factor = shape !== "brace" && input.look === "neo" ? 2 : 1;
  const w = b.width + factor * px,
    h = b.height + factor * py,
    r = Math.max(5, 0.1 * h);
  const curves =
    shape === "brace"
      ? [curve("left", left(w, h, r))]
      : shape === "brace-r"
        ? [curve("right", right(w, h, r))]
        : [curve("right", bothRight(w, h, r)), curve("left", left(w, h, r))];
  const rawAttachmentPoints = braceAttachment(shape, w, h, r);
  const rawBounds = bounds([
    ...rawAttachmentPoints,
    ...curves.flatMap((part) =>
      part.commands.filter(
        (c): c is Extract<FlowCommentCommand, { kind: "move" | "line" }> =>
          c.kind === "move" || c.kind === "line",
      ),
    ),
  ]);
  const nodeBounds = {
    x: -rawBounds.width / 2,
    y: -rawBounds.height / 2,
    width: rawBounds.width,
    height: rawBounds.height,
  };
  const attachmentBounds = bounds(rawAttachmentPoints);
  const groupTranslation = {
    x: shape === "brace" ? r : shape === "brace-r" ? -r : 0.75 * r,
    y: 0,
  };
  const labelTransform = {
    x: -w / 2 + (shape === "brace" ? r : padding / 2) - localX,
    y: -h / 2 + padding / 2 - localY,
  };
  return {
    shape,
    contentWidth: w,
    contentHeight: h,
    radius: r,
    nodeBounds,
    paintBounds: { ...rawBounds, x: rawBounds.x + groupTranslation.x },
    groupTranslation,
    curves,
    rawAttachmentPoints,
    attachmentKind: "polygon",
    attachmentPoints: rawAttachmentPoints.map((p) => ({
      x: p.x - attachmentBounds.x + nodeBounds.x,
      y: p.y - attachmentBounds.y + nodeBounds.y,
    })),
    labelTransform,
    labelBounds: {
      x: labelTransform.x + localX,
      y: labelTransform.y + localY,
      width: b.width,
      height: b.height,
    },
    arcs: [],
  };
}

/** Saved bounds map the official router's centered natural node rectangle.
 * Handler translations are applied to paint, never to attachment rectPoints.
 */
export function projectFlowCommentGeometry(
  g: FlowCommentGeometry,
  width: number,
  height: number,
  x = 0,
  y = 0,
): FlowCommentProjection {
  dimension(width, "width", true);
  dimension(height, "height", true);
  finite(x, "x");
  finite(y, "y");
  const scaleX = width / g.nodeBounds.width,
    scaleY = height / g.nodeBounds.height;
  const point = (p: FlowCommentPoint, painted = false): FlowCommentPoint => ({
    x: x + width / 2 + (p.x + (painted ? g.groupTranslation.x : 0)) * scaleX,
    y: y + height / 2 + (p.y + (painted ? g.groupTranslation.y : 0)) * scaleY,
  });
  const label = point(g.labelBounds);
  return {
    bounds: { x, y, width, height },
    scaleX,
    scaleY,
    attachmentKind: g.attachmentKind,
    curves: g.curves.map((part) => ({
      ...part,
      commands: part.commands.map((c) => {
        if (c.kind === "close") return c;
        const p = point(c, true);
        if (c.kind !== "arc") return { ...c, ...p };
        // Every official bang arc is circular: diagonal scaling is exact with
        // rx*sx, ry*sy and zero rotation; equal scaling retains the source 1°.
        return {
          ...c,
          ...p,
          rx: c.rx * scaleX,
          ry: c.ry * scaleY,
          rotation: scaleX === scaleY ? c.rotation : 0,
        };
      }),
    })),
    attachmentPoints: g.attachmentPoints.map((p) => point(p)),
    paintAttachmentPoints: g.rawAttachmentPoints.map((p) => point(p, true)),
    labelBounds: {
      ...label,
      width: g.labelBounds.width * scaleX,
      height: g.labelBounds.height * scaleY,
    },
  };
}
