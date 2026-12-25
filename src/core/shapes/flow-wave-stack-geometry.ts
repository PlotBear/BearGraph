/** Exact deterministic contours from pinned Mermaid 12.2.0/c9b12739:
 * util.generateFullSineWavePoints, linedWaveEdgedRect, waveRectangle,
 * multiWaveEdgedRectangle and multiRect. Runtime only; no persisted geometry.
 */
export type FlowWaveStackShape = "lin-doc" | "flag" | "docs" | "st-rect";

export interface FlowWaveStackPoint {
  readonly x: number;
  readonly y: number;
}

export interface FlowWaveStackBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface FlowWaveStackLabelBox {
  readonly width: number;
  readonly height: number;
  readonly x?: number;
  readonly y?: number;
  readonly left?: number;
  readonly top?: number;
}

export interface FlowWaveStackOptions {
  readonly look?: "classic" | "neo" | "handDrawn";
  readonly useHtmlLabels?: boolean;
  /** Effective node.padding, already resolved by the importer when supplied. */
  readonly padding?: number;
}

export interface FlowWaveStackPart {
  readonly role: "body" | "divider" | "outer" | "inner";
  readonly points: readonly FlowWaveStackPoint[];
  readonly open?: true;
  readonly fill: "body" | "none";
}

export interface FlowWaveStackGeometry {
  /** Points in local final-box coordinates, ordered back to front. */
  readonly parts: readonly FlowWaveStackPart[];
  /** Filled outer silhouette, independent of inner layers and divider. */
  readonly outerBoundary: readonly FlowWaveStackPoint[];
  /** Exact pinned node.intersect polygon. lin-doc passes its retraced divider
   * as well: its protruding tip can catch a narrow set of lower-left rays.
   * Keep this upstream quirk explicit rather than silently idealizing ports. */
  readonly attachmentBoundary: readonly FlowWaveStackPoint[];
  /** Complete upstream polygon, including lin-doc's retraced internal seam. */
  readonly officialPoints: readonly FlowWaveStackPoint[];
  readonly bounds: FlowWaveStackBox;
  readonly labelOrigin: FlowWaveStackPoint;
  readonly labelSize: { readonly width: number; readonly height: number };
  readonly source: {
    readonly width: number;
    readonly height: number;
    readonly amplitude: number;
    readonly finalHeight: number;
    readonly offset: number;
    readonly paintTranslateY: number;
    readonly bounds: FlowWaveStackBox;
    readonly scaleX: number;
    readonly scaleY: number;
  };
}

export function isFlowWaveStackShape(
  value: unknown,
): value is FlowWaveStackShape {
  return (
    value === "lin-doc" ||
    value === "flag" ||
    value === "docs" ||
    value === "st-rect"
  );
}

function finite(...values: number[]): void {
  if (!values.every(Number.isFinite)) throw Error("FLOW_WAVE_STACK_NON_FINITE");
}

function checkShape(shape: FlowWaveStackShape): void {
  if (!isFlowWaveStackShape(shape))
    throw Error("FLOW_WAVE_STACK_UNSUPPORTED_SHAPE");
}

function checkLabel(label: FlowWaveStackLabelBox): void {
  finite(
    label.width,
    label.height,
    label.x ?? 0,
    label.y ?? 0,
    label.left ?? 0,
    label.top ?? 0,
  );
  if (label.width < 0 || label.height < 0)
    throw Error("FLOW_WAVE_STACK_INVALID_LABEL");
}

const p = (x: number, y: number): FlowWaveStackPoint => ({ x, y });

/** Preserve upstream operation order: 50 steps, 51 samples including endpoints.
 * The phase is based on signed deltaX/cycles; reversing x is significant.
 * This is a polyline, not a cubic approximation or an ideal sine path. */
export function flowWaveStackSinePoints(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  amplitude: number,
  cycles: number,
): readonly FlowWaveStackPoint[] {
  finite(x1, y1, x2, y2, amplitude, cycles);
  if (x1 === x2 || cycles === 0) throw Error("FLOW_WAVE_STACK_DEGENERATE_WAVE");
  const points: FlowWaveStackPoint[] = [],
    dx = x2 - x1,
    dy = y2 - y1;
  const cycleLength = dx / cycles,
    frequency = (2 * Math.PI) / cycleLength,
    midY = y1 + dy / 2;
  for (let i = 0; i <= 50; i++) {
    const x = x1 + (i / 50) * dx;
    points.push(p(x, midY + amplitude * Math.sin(frequency * (x - x1))));
  }
  return points;
}

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

/** Mirrors the existing Flow configuration boundary, without changing it. */
export function flowWaveStackOptions(config?: unknown): FlowWaveStackOptions {
  const root = record(config),
    flow = record(root.flowchart),
    look = flow.look ?? root.look ?? "neo";
  const padding =
    typeof flow.padding === "number" &&
    Number.isFinite(flow.padding) &&
    flow.padding >= 0
      ? flow.padding || 8
      : 15;
  const htmlLabels = root.htmlLabels ?? flow.htmlLabels;
  return {
    look: look === "neo" || look === "handDrawn" ? look : "classic",
    padding,
    ...(typeof htmlLabels === "boolean" ? { useHtmlLabels: htmlLabels } : {}),
  };
}

function resolve(options: FlowWaveStackOptions) {
  const look = options.look ?? "neo",
    padding = options.padding ?? 15;
  finite(padding);
  if (padding < 0) throw Error("FLOW_WAVE_STACK_INVALID_PADDING");
  return {
    look,
    padding,
    px: look === "neo" ? 16 : padding,
    py: look === "neo" ? 12 : padding,
  };
}

function extent(points: readonly FlowWaveStackPoint[]): FlowWaveStackBox {
  const x = Math.min(...points.map((point) => point.x)),
    y = Math.min(...points.map((point) => point.y));
  return {
    x,
    y,
    width: Math.max(...points.map((point) => point.x)) - x,
    height: Math.max(...points.map((point) => point.y)) - y,
  };
}

/** Constructs original centered handler coordinates BEFORE normalization.
 * The outer and inner closed stack paths are the actual upstream polygons,
 * not three overlaid rectangles/documents. Translation belongs to paint;
 * official intersectPolygon independently aligns minX/minY to node bounds. */
function construct(
  shape: FlowWaveStackShape,
  w: number,
  h: number,
  options: FlowWaveStackOptions,
  label: FlowWaveStackLabelBox,
  adjustFinalHeight = true,
) {
  const { look, padding } = resolve(options);
  const a =
    shape === "st-rect"
      ? 0
      : shape === "flag"
        ? h / 8
        : look === "neo"
          ? h / 4
          : h / 8;
  const fh =
    shape === "flag"
      ? h + a * 2
      : shape === "lin-doc"
        ? h + a
        : shape === "docs"
          ? h + (adjustFinalHeight ? a / 2 : -a / 2)
          : h;
  const o =
    shape === "st-rect" ? (look === "neo" ? 10 : 5) : shape === "docs" ? 10 : 0;
  const x = -w / 2,
    y = -fh / 2,
    ty = shape === "lin-doc" || shape === "docs" ? -a / 2 : 0;
  const cx = (label.x ?? 0) - (label.left ?? 0),
    cy = (label.y ?? 0) - (label.top ?? 0);
  let outer: readonly FlowWaveStackPoint[],
    official: readonly FlowWaveStackPoint[],
    parts: FlowWaveStackPart[],
    origin: FlowWaveStackPoint;
  if (shape === "lin-doc") {
    const left = -w / 2 - (w / 2) * 0.1,
      right = w / 2 + (w / 2) * 0.1;
    outer = [
      p(left, y),
      p(left, fh / 2),
      ...flowWaveStackSinePoints(left, fh / 2, right, fh / 2, a, 0.8),
      p(right, y),
      p(left, y),
    ];
    const seam = [p(x, y), p(x, (fh / 2) * 1.1), p(x, y)];
    official = [...outer, ...seam];
    parts = [
      { role: "body", points: outer, fill: "body" },
      { role: "divider", points: seam, fill: "none", open: true },
    ];
    origin = p(
      -w / 2 + padding + ((w / 2) * 0.1) / 2 - cx,
      -h / 2 + padding - a - cy,
    );
  } else if (shape === "flag") {
    outer = [
      p(x, fh / 2),
      ...flowWaveStackSinePoints(x, fh / 2, -x, fh / 2, a, 1),
      p(-x, y),
      ...flowWaveStackSinePoints(-x, y, x, y, a, -1),
    ];
    official = outer;
    parts = [{ role: "body", points: outer, fill: "body" }];
    // waveRectangle does NOT replace labelHelper's default transform.
    origin = p(
      options.useHtmlLabels === false ? 0 : -label.width / 2,
      -label.height / 2,
    );
  } else {
    const wave =
      shape === "docs"
        ? flowWaveStackSinePoints(
            x - o,
            y + fh + o,
            x + w - o,
            y + fh + o,
            a,
            0.8,
          )
        : [];
    const bottom = shape === "docs" ? wave[wave.length - 1]!.y : y + h + o;
    outer = [
      p(x - o, y + o),
      p(x - o, y + fh + o),
      ...wave,
      ...(shape === "st-rect" ? [p(x + w - o, y + h + o)] : []),
      p(x + w - o, bottom - o),
      p(x + w, bottom - o),
      p(x + w, bottom - 2 * o),
      p(x + w + o, bottom - 2 * o),
      p(x + w + o, y - o),
      p(x + o, y - o),
      p(x + o, y),
      p(x, y),
      p(x, y + o),
    ];
    const inner = [
      p(x, y + o),
      p(x + w - o, y + o),
      p(x + w - o, bottom - o),
      p(x + w, bottom - o),
      p(x + w, y),
      p(x, y),
    ];
    official = outer;
    parts = [
      { role: "outer", points: outer, fill: "body" },
      { role: "inner", points: inner, fill: "body" },
    ];
    origin = p(-label.width / 2 - o - cx, -label.height / 2 + o - a - cy);
  }
  const painted = parts.flatMap((part) =>
    part.points.map((point) => p(point.x, point.y + ty)),
  );
  return {
    parts,
    outer,
    official,
    origin,
    rawBounds: extent(painted),
    w,
    h,
    a,
    fh,
    o,
    ty,
  };
}

function normalize(
  raw: ReturnType<typeof construct>,
  label: FlowWaveStackLabelBox,
  width = raw.rawBounds.width,
  height = raw.rawBounds.height,
): FlowWaveStackGeometry {
  const box = raw.rawBounds,
    sx = width / box.width,
    sy = height / box.height;
  const paint = (point: FlowWaveStackPoint) =>
    p((point.x - box.x) * sx, (point.y + raw.ty - box.y) * sy);
  // Exactly intersectPolygon's min-coordinate alignment. Inner stack paint
  // is excluded; lin-doc's actual full polygon includes its retraced divider.
  const boundaryBounds = extent(raw.outer);
  const boundary = (point: FlowWaveStackPoint) =>
    p((point.x - boundaryBounds.x) * sx, (point.y - boundaryBounds.y) * sy);
  return {
    parts: raw.parts.map((part) => ({
      ...part,
      points: part.points.map(paint),
    })),
    outerBoundary: raw.outer.map(boundary),
    attachmentBoundary: raw.official.map(boundary),
    officialPoints: raw.official.map(boundary),
    bounds: { x: 0, y: 0, width, height },
    labelOrigin: p((raw.origin.x - box.x) * sx, (raw.origin.y - box.y) * sy),
    labelSize: { width: label.width * sx, height: label.height * sy },
    source: {
      width: raw.w,
      height: raw.h,
      amplitude: raw.a,
      finalHeight: raw.fh,
      offset: raw.o,
      paintTranslateY: raw.ty,
      bounds: box,
      scaleX: sx,
      scaleY: sy,
    },
  };
}

/** Final saved bounds -> exact sampled runtime parts, NOT natural sizing.
 * Ordinary sizes invert actual sampled extents, retaining fixed 5/10 offsets.
 * Tiny authored stack boxes cannot contain fixed offsets: use a 10-unit body
 * then fit the WHOLE official contour affinely; never substitute a rectangle.
 * This tiny-box rule is editor behavior, not upstream automatic sizing.
 */
export function flowWaveStackGeometry(
  shape: FlowWaveStackShape,
  width: number,
  height: number,
  options: FlowWaveStackOptions = {},
  label: FlowWaveStackLabelBox = { width: 0, height: 0 },
): FlowWaveStackGeometry {
  checkShape(shape);
  finite(width, height);
  checkLabel(label);
  if (width <= 0 || height <= 0) throw Error("FLOW_WAVE_STACK_INVALID_BOUNDS");
  const { look } = resolve(options),
    ratio = look === "neo" ? 1 / 4 : 1 / 8;
  const max08 = Math.max(
    ...flowWaveStackSinePoints(0, 0, 1, 0, 1, 0.8).map((point) => point.y),
  );
  const max1 = Math.max(
    ...flowWaveStackSinePoints(0, 0, 1, 0, 1, 1).map((point) => point.y),
  );
  const o =
    shape === "st-rect" ? (look === "neo" ? 10 : 5) : shape === "docs" ? 10 : 0;
  const w =
    shape === "lin-doc" ? width / 1.1 : o ? Math.max(10, width - o * 2) : width;
  const h =
    shape === "lin-doc"
      ? height / (1 + ratio * (1 + max08))
      : shape === "flag"
        ? height / (1 + (2 + 2 * max1) / 8)
        : shape === "docs"
          ? Math.max(10, (height - 20) / (1 + ratio * (0.5 + max08)))
          : Math.max(10, height - o * 2);
  const geometry = normalize(
    construct(shape, w, h, options, label),
    label,
    width,
    height,
  );
  if (shape !== "lin-doc") return geometry;
  // Authored bounds need not be the upstream natural label+padding size.
  // Center the fixed-size glyph box in the writing area to the right of the
  // divider, above the wave, instead of replaying natural-size padding.
  const { bounds, scaleX, scaleY, amplitude } = geometry.source;
  return {
    ...geometry,
    labelOrigin: p(
      (w * 0.025 - bounds.x) * scaleX -
        ((label.x ?? 0) - (label.left ?? 0)) -
        label.width / 2,
      (-amplitude - bounds.y) * scaleY -
        ((label.y ?? 0) - (label.top ?? 0)) -
        label.height / 2,
    ),
  };
}

/** DOM label-group transform relative to final body center. Keeps the native
 * SVG/HTML label anchor distinction; the DOM tree itself remains unmodified. */
export function flowWaveStackLabelTranslation(
  shape: FlowWaveStackShape,
  width: number,
  height: number,
  label: FlowWaveStackLabelBox,
  options: FlowWaveStackOptions = {},
): FlowWaveStackPoint {
  const geometry = flowWaveStackGeometry(shape, width, height, options, label);
  return p(
    geometry.labelOrigin.x - width / 2,
    geometry.labelOrigin.y - height / 2,
  );
}
