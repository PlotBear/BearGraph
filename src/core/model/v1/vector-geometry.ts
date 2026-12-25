import { ptToPx } from "./units.js";

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface RectGeometry {
  readonly kind: "rect";
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly rx?: number;
  readonly ry?: number;
}

export interface EllipseGeometry {
  readonly kind: "ellipse";
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
}

export interface ArcPathCommand {
  readonly kind: "arc";
  readonly rx: number;
  readonly ry: number;
  readonly rotation: number;
  readonly largeArc: boolean;
  readonly sweep: boolean;
  readonly x: number;
  readonly y: number;
}

export interface MovePathCommand {
  readonly kind: "move";
  readonly x: number;
  readonly y: number;
}

export interface LinePathCommand {
  readonly kind: "line";
  readonly x: number;
  readonly y: number;
}

export interface CubicPathCommand {
  readonly kind: "cubic";
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly x: number;
  readonly y: number;
}

export interface ClosePathCommand {
  readonly kind: "close";
}

export type PathCommand =
  | MovePathCommand
  | LinePathCommand
  | CubicPathCommand
  | ArcPathCommand
  | ClosePathCommand;

export interface PathGeometry {
  readonly kind: "path";
  /** Explicit runtime open strokes; omitted preserves the closed-path contract. */
  readonly open?: true;
  readonly commands: readonly PathCommand[];
  readonly fillRule?: "nonzero" | "evenodd";
}

export interface PolylineGeometry {
  readonly kind: "polyline";
  readonly points: readonly Point[];
}

export interface PolygonGeometry {
  readonly kind: "polygon";
  readonly points: readonly Point[];
}

export interface ArcGeometry {
  readonly kind: "arc";
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
  readonly startAngle: number;
  readonly endAngle: number;
}

export interface CubicBezierGeometry {
  readonly kind: "cubic-bezier";
  readonly start: Point;
  readonly control1: Point;
  readonly control2: Point;
  readonly end: Point;
}

export interface TextGeometry {
  /** Host-measured glyph ink; baseline/advance remain in the layout box. */
  readonly inkBounds?: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  readonly kind: "text";
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface GroupGeometry {
  readonly kind: "group";
  readonly children: readonly VectorPart[];
  readonly transform?: VectorTransform;
}

export interface ImageGeometry {
  readonly kind: "image";
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly fit?: "contain" | "cover" | "fill" | "none";
}

export interface VectorTransform {
  readonly translateX?: number;
  readonly translateY?: number;
  readonly scaleX?: number;
  readonly scaleY?: number;
  readonly rotationDegrees?: number;
}

export interface VectorMatrix {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  readonly e: number;
  readonly f: number;
}

export const IDENTITY_VECTOR_MATRIX: VectorMatrix = Object.freeze({
  a: 1,
  b: 0,
  c: 0,
  d: 1,
  e: 0,
  f: 0,
});

export function composeVectorMatrices(
  m: VectorMatrix,
  n: VectorMatrix,
): VectorMatrix {
  return {
    a: m.a * n.a + m.c * n.b,
    b: m.b * n.a + m.d * n.b,
    c: m.a * n.c + m.c * n.d,
    d: m.b * n.c + m.d * n.d,
    e: m.a * n.e + m.c * n.f + m.e,
    f: m.b * n.e + m.d * n.f + m.f,
  };
}

/** Matches SVG's rotate → translate → scale serialization (R × T × S). */
export function vectorTransformMatrix(
  transform?: VectorTransform,
): VectorMatrix {
  const angle = ((transform?.rotationDegrees ?? 0) * Math.PI) / 180;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const x = transform?.translateX ?? 0,
    y = transform?.translateY ?? 0;
  return {
    a: cos * (transform?.scaleX ?? 1),
    b: sin * (transform?.scaleX ?? 1),
    c: -sin * (transform?.scaleY ?? 1),
    d: cos * (transform?.scaleY ?? 1),
    e: cos * x - sin * y,
    f: sin * x + cos * y,
  };
}

export function transformVectorPoint(
  matrix: VectorMatrix,
  point: Point,
): Point {
  return {
    x: matrix.a * point.x + matrix.c * point.y + matrix.e,
    y: matrix.b * point.x + matrix.d * point.y + matrix.f,
  };
}

export type VectorGeometry =
  | RectGeometry
  | EllipseGeometry
  | PathGeometry
  | PolylineGeometry
  | PolygonGeometry
  | ArcGeometry
  | CubicBezierGeometry
  | TextGeometry
  | GroupGeometry
  | ImageGeometry;

export interface VectorStyle {
  /** Semantic business object/theme color key resolved by the consuming renderer. */
  readonly fillToken?: string;
  /** Semantic business object/theme stroke color key resolved by the consuming renderer. */
  readonly strokeToken?: string;
  readonly fill?: string;
  readonly stroke?: string;
  readonly strokeWidth?: number;
  readonly opacity?: number;
  readonly dashArray?: readonly number[];
  readonly lineCap?: "butt" | "round" | "square";
  readonly lineJoin?: "miter" | "round" | "bevel";
}

export interface RichTextLayout {
  readonly content: string;
  readonly fontSizePt: number;
  readonly fontWeight?: number;
  readonly fontStyle?: "normal" | "italic";
  /** Derived runtime member paint; static semantics remain in GraphJSON. */
  readonly textDecoration?: "underline";
  /** Runtime text-box alignment. Omitted retains the historical left default. */
  readonly textAlign?: "left" | "center" | "right";
  /** Runtime typography only; never author/persistent GraphJson fields. */
  readonly fontFamily?: string;
  /** Alphabetic uses text-box bottom as baseline; central centers the em box; omitted keeps SVG middle. */
  readonly baseline?: "alphabetic" | "central";
  /** Spacing of laid-out lines in vector units. */
  readonly lineHeight?: number;
  /** Visual wrapping. The original editable value remains in content. */
  readonly lines?: readonly string[];
}

export interface VectorPart {
  readonly componentId: string;
  readonly objectId?: string;
  readonly portId?: string;
  readonly role: string;
  readonly geometry: VectorGeometry;
  readonly style: VectorStyle;
  readonly transform?: VectorTransform;
  readonly zIndex?: number;
  readonly text?: RichTextLayout;
  readonly hitRegion?: PathGeometry;
  readonly clip?: PathGeometry;
  readonly assetId?: string;
}

type UnknownRecord = Record<string, unknown>;

const GEOMETRY_KINDS = new Set([
  "rect",
  "ellipse",
  "path",
  "polyline",
  "polygon",
  "arc",
  "cubic-bezier",
  "text",
  "group",
  "image",
]);

const PART_KEYS = new Set([
  "componentId",
  "objectId",
  "portId",
  "role",
  "geometry",
  "style",
  "transform",
  "zIndex",
  "text",
  "hitRegion",
  "clip",
  "assetId",
]);

const TRANSFORM_KEYS = new Set([
  "translateX",
  "translateY",
  "scaleX",
  "scaleY",
  "rotationDegrees",
]);

const STYLE_KEYS = new Set([
  "fillToken",
  "strokeToken",
  "fill",
  "stroke",
  "strokeWidth",
  "opacity",
  "dashArray",
  "lineCap",
  "lineJoin",
]);

const TEXT_KEYS = new Set([
  "content",
  "fontSizePt",
  "fontWeight",
  "fontStyle",
  "textDecoration",
  "textAlign",
  "fontFamily",
  "baseline",
  "lineHeight",
  "lines",
]);

function invalid(code: string, message: string): never {
  throw new Error(`${code}: ${message}`);
}

function record(value: unknown, code: string, label: string): UnknownRecord {
  if (!value || typeof value !== "object" || Array.isArray(value))
    invalid(code, `${label} must be an object`);
  return value as UnknownRecord;
}

function exact(
  value: unknown,
  keys: ReadonlySet<string>,
  code: string,
  label: string,
): UnknownRecord {
  const result = record(value, code, label);
  for (const key of Object.keys(result))
    if (!keys.has(key)) invalid(code, `${label} contains unknown field ${key}`);
  return result;
}

function finite(value: unknown, code = "INVALID_VECTOR_GEOMETRY"): number {
  if (typeof value !== "number" || !Number.isFinite(value))
    invalid(code, "coordinate must be finite");
  return value;
}

function nonNegativeDimension(value: unknown): number {
  return nonNegative(value);
}

function nonNegative(value: unknown, code = "INVALID_VECTOR_GEOMETRY"): number {
  const number = finite(value, code);
  if (number < 0) invalid(code, "value must be non-negative");
  return number;
}

function text(value: unknown, code: string, label: string): string {
  if (typeof value !== "string" || value.length === 0)
    invalid(code, `${label} must be a non-empty string`);
  return value;
}

function point(value: unknown): Point {
  const raw = exact(
    value,
    new Set(["x", "y"]),
    "INVALID_VECTOR_GEOMETRY",
    "point",
  );
  return Object.freeze({ x: finite(raw.x), y: finite(raw.y) });
}

function points(value: unknown, minimum: number): readonly Point[] {
  if (!Array.isArray(value) || value.length < minimum)
    invalid(
      "INVALID_VECTOR_GEOMETRY",
      `points requires at least ${minimum} point(s)`,
    );
  return Object.freeze(value.map(point));
}

function transform(value: unknown): VectorTransform {
  const raw = exact(
    value,
    TRANSFORM_KEYS,
    "INVALID_VECTOR_GEOMETRY",
    "transform",
  );
  const out: Record<string, number> = {};
  for (const [key, child] of Object.entries(raw)) out[key] = finite(child);
  if (out.scaleX !== undefined && out.scaleX === 0)
    invalid("INVALID_VECTOR_GEOMETRY", "scaleX must not be zero");
  if (out.scaleY !== undefined && out.scaleY === 0)
    invalid("INVALID_VECTOR_GEOMETRY", "scaleY must not be zero");
  return Object.freeze(out) as VectorTransform;
}

function pathGeometry(value: unknown): PathGeometry {
  const raw = exact(
    value,
    new Set(["kind", "commands", "fillRule", "open"]),
    "INVALID_VECTOR_GEOMETRY",
    "path",
  );
  if (
    raw.kind !== "path" ||
    !Array.isArray(raw.commands) ||
    raw.commands.length < 2
  ) {
    invalid("INVALID_VECTOR_GEOMETRY", "path requires at least two commands");
  }
  const commands: PathCommand[] = raw.commands.map((candidate) => {
    const command = record(
      candidate,
      "INVALID_VECTOR_GEOMETRY",
      "path command",
    );
    if (command.kind === "close") {
      const item = exact(
        command,
        new Set(["kind"]),
        "INVALID_VECTOR_GEOMETRY",
        "close command",
      );
      return Object.freeze({ kind: "close" as const });
    }
    if (command.kind === "move" || command.kind === "line") {
      const item = exact(
        command,
        new Set(["kind", "x", "y"]),
        "INVALID_VECTOR_GEOMETRY",
        "path command",
      );
      return Object.freeze({
        kind: item.kind,
        x: finite(item.x),
        y: finite(item.y),
      }) as MovePathCommand | LinePathCommand;
    }
    if (command.kind === "cubic") {
      const item = exact(
        command,
        new Set(["kind", "x1", "y1", "x2", "y2", "x", "y"]),
        "INVALID_VECTOR_GEOMETRY",
        "cubic command",
      );
      return Object.freeze({
        kind: "cubic",
        x1: finite(item.x1),
        y1: finite(item.y1),
        x2: finite(item.x2),
        y2: finite(item.y2),
        x: finite(item.x),
        y: finite(item.y),
      });
    }
    if (command.kind === "arc") {
      const item = exact(
        command,
        new Set([
          "kind",
          "rx",
          "ry",
          "rotation",
          "largeArc",
          "sweep",
          "x",
          "y",
        ]),
        "INVALID_VECTOR_GEOMETRY",
        "arc command",
      );
      if (typeof item.largeArc !== "boolean" || typeof item.sweep !== "boolean")
        invalid("INVALID_VECTOR_GEOMETRY", "arc flags must be boolean");
      return Object.freeze({
        kind: "arc",
        rx: nonNegativeDimension(item.rx),
        ry: nonNegativeDimension(item.ry),
        rotation: finite(item.rotation),
        largeArc: item.largeArc,
        sweep: item.sweep,
        x: finite(item.x),
        y: finite(item.y),
      });
    }
    invalid("INVALID_VECTOR_GEOMETRY", "unknown path command");
  });
  if (raw.open !== undefined && raw.open !== true)
    invalid("INVALID_VECTOR_GEOMETRY", "open must be explicitly true");
  if (
    commands[0]?.kind !== "move" ||
    (raw.open === true
      ? commands.some((c) => c.kind === "close") ||
        commands.at(-1)?.kind === "move"
      : commands.at(-1)?.kind !== "close")
  ) {
    invalid(
      "INVALID_VECTOR_GEOMETRY",
      "path requires a move start and a valid closed or explicitly open ending",
    );
  }
  const fillRule = raw.fillRule;
  if (
    fillRule !== undefined &&
    fillRule !== "nonzero" &&
    fillRule !== "evenodd"
  )
    invalid("INVALID_VECTOR_GEOMETRY", "invalid fillRule");
  return Object.freeze({
    kind: "path",
    ...(raw.open === true ? { open: true as const } : {}),
    commands: Object.freeze(commands),
    ...(fillRule === undefined ? {} : { fillRule }),
  });
}

function geometry(value: unknown): VectorGeometry {
  const raw = record(value, "INVALID_VECTOR_GEOMETRY", "geometry");
  if (typeof raw.kind !== "string" || !GEOMETRY_KINDS.has(raw.kind))
    invalid("INVALID_VECTOR_GEOMETRY", "unknown geometry kind");
  switch (raw.kind) {
    case "rect": {
      const item = exact(
        raw,
        new Set(["kind", "x", "y", "width", "height", "rx", "ry"]),
        "INVALID_VECTOR_GEOMETRY",
        "rect",
      );
      const rx = item.rx === undefined ? undefined : nonNegative(item.rx);
      const ry = item.ry === undefined ? undefined : nonNegative(item.ry);
      return Object.freeze({
        kind: "rect",
        x: finite(item.x),
        y: finite(item.y),
        width: nonNegativeDimension(item.width),
        height: nonNegativeDimension(item.height),
        ...(rx === undefined ? {} : { rx }),
        ...(ry === undefined ? {} : { ry }),
      });
    }
    case "ellipse": {
      const item = exact(
        raw,
        new Set(["kind", "cx", "cy", "rx", "ry"]),
        "INVALID_VECTOR_GEOMETRY",
        "ellipse",
      );
      return Object.freeze({
        kind: "ellipse",
        cx: finite(item.cx),
        cy: finite(item.cy),
        rx: nonNegativeDimension(item.rx),
        ry: nonNegativeDimension(item.ry),
      });
    }
    case "polyline": {
      const item = exact(
        raw,
        new Set(["kind", "points"]),
        "INVALID_VECTOR_GEOMETRY",
        "polyline",
      );
      return Object.freeze({
        kind: "polyline",
        points: points(item.points, 2),
      });
    }
    case "polygon": {
      const item = exact(
        raw,
        new Set(["kind", "points"]),
        "INVALID_VECTOR_GEOMETRY",
        "polygon",
      );
      return Object.freeze({ kind: "polygon", points: points(item.points, 3) });
    }
    case "arc": {
      const item = exact(
        raw,
        new Set(["kind", "cx", "cy", "rx", "ry", "startAngle", "endAngle"]),
        "INVALID_VECTOR_GEOMETRY",
        "arc",
      );
      return Object.freeze({
        kind: "arc",
        cx: finite(item.cx),
        cy: finite(item.cy),
        rx: nonNegativeDimension(item.rx),
        ry: nonNegativeDimension(item.ry),
        startAngle: finite(item.startAngle),
        endAngle: finite(item.endAngle),
      });
    }
    case "cubic-bezier": {
      const item = exact(
        raw,
        new Set(["kind", "start", "control1", "control2", "end"]),
        "INVALID_VECTOR_GEOMETRY",
        "cubic bezier",
      );
      return Object.freeze({
        kind: "cubic-bezier",
        start: point(item.start),
        control1: point(item.control1),
        control2: point(item.control2),
        end: point(item.end),
      });
    }
    case "text": {
      const item = exact(
        raw,
        new Set(["kind", "x", "y", "width", "height", "inkBounds"]),
        "INVALID_VECTOR_GEOMETRY",
        "text geometry",
      );
      const ink =
        item.inkBounds === undefined
          ? undefined
          : exact(
              item.inkBounds,
              new Set(["x", "y", "width", "height"]),
              "INVALID_VECTOR_GEOMETRY",
              "text ink",
            );
      const inkBounds =
        ink &&
        Object.freeze({
          x: finite(ink.x),
          y: finite(ink.y),
          width: nonNegativeDimension(ink.width),
          height: nonNegativeDimension(ink.height),
        });
      return Object.freeze({
        kind: "text",
        x: finite(item.x),
        y: finite(item.y),
        width: nonNegativeDimension(item.width),
        height: nonNegativeDimension(item.height),
        ...(inkBounds ? { inkBounds } : {}),
      });
    }
    case "group": {
      const item = exact(
        raw,
        new Set(["kind", "children", "transform"]),
        "INVALID_VECTOR_GEOMETRY",
        "group",
      );
      if (!Array.isArray(item.children))
        invalid("INVALID_VECTOR_GEOMETRY", "group children must be an array");
      const children = item.children.map(normalizeVectorPart);
      return Object.freeze({
        kind: "group",
        children: Object.freeze(children),
        ...(item.transform === undefined
          ? {}
          : { transform: transform(item.transform) }),
      });
    }
    case "image": {
      const item = exact(
        raw,
        new Set(["kind", "x", "y", "width", "height", "fit"]),
        "INVALID_VECTOR_GEOMETRY",
        "image",
      );
      const fit = item.fit;
      if (
        fit !== undefined &&
        fit !== "contain" &&
        fit !== "cover" &&
        fit !== "fill" &&
        fit !== "none"
      )
        invalid("INVALID_VECTOR_GEOMETRY", "invalid image fit");
      return Object.freeze({
        kind: "image",
        x: finite(item.x),
        y: finite(item.y),
        width: nonNegativeDimension(item.width),
        height: nonNegativeDimension(item.height),
        ...(fit === undefined ? {} : { fit }),
      });
    }
    case "path":
      return pathGeometry(raw);
    default:
      invalid("INVALID_VECTOR_GEOMETRY", "unknown geometry kind");
  }
}

function style(value: unknown): VectorStyle {
  const raw = exact(value, STYLE_KEYS, "INVALID_VECTOR_STYLE", "style");
  const output: Record<string, unknown> = {};
  if (raw.fillToken !== undefined)
    output.fillToken = text(raw.fillToken, "INVALID_VECTOR_STYLE", "fillToken");
  if (raw.strokeToken !== undefined)
    output.strokeToken = text(
      raw.strokeToken,
      "INVALID_VECTOR_STYLE",
      "strokeToken",
    );
  for (const key of ["fill", "stroke"] as const) {
    if (raw[key] === undefined) continue;
    if (typeof raw[key] !== "string" || raw[key]!.length === 0)
      invalid("INVALID_VECTOR_STYLE", `${key} must be a non-empty string`);
    output[key] = raw[key];
  }
  if (raw.strokeWidth !== undefined)
    output.strokeWidth = nonNegative(raw.strokeWidth, "INVALID_VECTOR_STYLE");
  if (raw.opacity !== undefined) {
    const opacity = finite(raw.opacity, "INVALID_VECTOR_STYLE");
    if (opacity < 0 || opacity > 1)
      invalid("INVALID_VECTOR_STYLE", "opacity must be between 0 and 1");
    output.opacity = opacity;
  }
  if (raw.dashArray !== undefined) {
    if (
      !Array.isArray(raw.dashArray) ||
      raw.dashArray.some(
        (item) =>
          typeof item !== "number" || !Number.isFinite(item) || item < 0,
      )
    )
      invalid(
        "INVALID_VECTOR_STYLE",
        "dashArray values must be non-negative finite numbers",
      );
    output.dashArray = Object.freeze([...raw.dashArray]);
  }
  for (const key of ["lineCap", "lineJoin"] as const) {
    if (raw[key] !== undefined) output[key] = raw[key];
  }
  if (
    output.lineCap !== undefined &&
    !["butt", "round", "square"].includes(String(output.lineCap))
  )
    invalid("INVALID_VECTOR_STYLE", "invalid lineCap");
  if (
    output.lineJoin !== undefined &&
    !["miter", "round", "bevel"].includes(String(output.lineJoin))
  )
    invalid("INVALID_VECTOR_STYLE", "invalid lineJoin");
  return Object.freeze(output) as VectorStyle;
}

function richText(value: unknown): RichTextLayout {
  const raw = exact(value, TEXT_KEYS, "UNKNOWN_TEXT_FIELD", "text");
  const content = raw.content;
  if (typeof content !== "string")
    invalid("INVALID_VECTOR_TEXT", "content must be a string");
  if (
    typeof raw.fontSizePt !== "number" ||
    !Number.isFinite(raw.fontSizePt) ||
    raw.fontSizePt <= 0
  )
    invalid("INVALID_FONT_SIZE", "fontSizePt must be a positive finite number");
  if (
    raw.fontWeight !== undefined &&
    (typeof raw.fontWeight !== "number" ||
      !Number.isInteger(raw.fontWeight) ||
      raw.fontWeight < 1 ||
      raw.fontWeight > 1000)
  )
    invalid(
      "INVALID_VECTOR_TEXT",
      "fontWeight must be an integer from 1 to 1000",
    );
  if (
    raw.fontStyle !== undefined &&
    raw.fontStyle !== "normal" &&
    raw.fontStyle !== "italic"
  )
    invalid("INVALID_VECTOR_TEXT", "invalid fontStyle");
  if (raw.textDecoration !== undefined && raw.textDecoration !== "underline")
    invalid("INVALID_VECTOR_TEXT", "invalid textDecoration");
  if (
    raw.textAlign !== undefined &&
    raw.textAlign !== "left" &&
    raw.textAlign !== "center" &&
    raw.textAlign !== "right"
  )
    invalid("INVALID_VECTOR_TEXT", "invalid textAlign");
  if (
    raw.fontFamily !== undefined &&
    (typeof raw.fontFamily !== "string" ||
      !raw.fontFamily.trim() ||
      /[\u0000-\u001f]/.test(raw.fontFamily))
  )
    invalid("INVALID_VECTOR_TEXT", "invalid fontFamily");
  if (
    raw.baseline !== undefined &&
    raw.baseline !== "alphabetic" &&
    raw.baseline !== "central"
  )
    invalid("INVALID_VECTOR_TEXT", "invalid baseline");
  if (
    raw.lineHeight !== undefined &&
    (typeof raw.lineHeight !== "number" ||
      !Number.isFinite(raw.lineHeight) ||
      raw.lineHeight <= 0)
  )
    invalid("INVALID_VECTOR_TEXT", "invalid lineHeight");
  if (
    raw.lines !== undefined &&
    (!Array.isArray(raw.lines) ||
      !raw.lines.length ||
      raw.lines.some((line) => typeof line !== "string") ||
      raw.lineHeight === undefined)
  )
    invalid("INVALID_VECTOR_TEXT", "invalid lines");
  return Object.freeze({
    content,
    fontSizePt: raw.fontSizePt,
    ...(raw.lines === undefined
      ? {}
      : { lines: Object.freeze([...(raw.lines as string[])]) }),
    ...(raw.lineHeight === undefined
      ? {}
      : { lineHeight: raw.lineHeight as number }),
    ...(raw.fontFamily === undefined
      ? {}
      : { fontFamily: raw.fontFamily as string }),
    ...(raw.baseline === undefined
      ? {}
      : { baseline: raw.baseline as "alphabetic" | "central" }),
    ...(raw.fontWeight === undefined
      ? {}
      : { fontWeight: raw.fontWeight as number }),
    ...(raw.fontStyle === undefined
      ? {}
      : { fontStyle: raw.fontStyle as "normal" | "italic" }),
    ...(raw.textDecoration === undefined
      ? {}
      : { textDecoration: raw.textDecoration as "underline" }),
    ...(raw.textAlign === undefined
      ? {}
      : { textAlign: raw.textAlign as "left" | "center" | "right" }),
  });
}

function normalizeVectorPart(value: unknown): VectorPart {
  const raw = exact(value, PART_KEYS, "UNKNOWN_VECTOR_FIELD", "vector part");
  const componentId = text(
    raw.componentId,
    "INVALID_COMPONENT_ID",
    "componentId",
  );
  const objectId =
    raw.objectId === undefined
      ? undefined
      : text(raw.objectId, "INVALID_OBJECT_ID", "objectId");
  const portId =
    raw.portId === undefined
      ? undefined
      : text(raw.portId, "INVALID_PORT_ID", "portId");
  const role = text(raw.role, "INVALID_VECTOR_ROLE", "role");
  const normalizedGeometry = geometry(raw.geometry);
  const normalizedStyle = style(raw.style);
  const normalizedTransform =
    raw.transform === undefined ? undefined : transform(raw.transform);
  const normalizedText =
    raw.text === undefined ? undefined : richText(raw.text);
  if (normalizedText !== undefined && normalizedGeometry.kind !== "text")
    invalid(
      "INVALID_VECTOR_GEOMETRY",
      "text layout only applies to text geometry",
    );
  if (normalizedGeometry.kind === "text" && normalizedText === undefined)
    invalid("INVALID_VECTOR_GEOMETRY", "text geometry requires text layout");
  if (normalizedGeometry.kind !== "text" && normalizedText !== undefined)
    invalid(
      "INVALID_VECTOR_GEOMETRY",
      "text layout only applies to text geometry",
    );
  if (
    normalizedGeometry.kind === "image" &&
    (raw.assetId === undefined ||
      typeof raw.assetId !== "string" ||
      raw.assetId.length === 0)
  )
    invalid("INVALID_VECTOR_GEOMETRY", "image geometry requires assetId");
  if (raw.assetId !== undefined && normalizedGeometry.kind !== "image")
    invalid(
      "INVALID_VECTOR_GEOMETRY",
      "assetId only applies to image geometry",
    );
  let zIndex: number | undefined;
  if (raw.zIndex !== undefined) {
    if (typeof raw.zIndex !== "number" || !Number.isInteger(raw.zIndex))
      invalid("INVALID_VECTOR_ORDER", "zIndex must be an integer");
    zIndex = raw.zIndex;
  }
  const hitRegion =
    raw.hitRegion === undefined ? undefined : pathGeometry(raw.hitRegion);
  const clip = raw.clip === undefined ? undefined : pathGeometry(raw.clip);
  if (clip?.open || hitRegion?.open)
    invalid(
      "INVALID_VECTOR_GEOMETRY",
      "clip and hitRegion require closed paths",
    );
  return Object.freeze({
    componentId,
    ...(objectId === undefined ? {} : { objectId }),
    ...(portId === undefined ? {} : { portId }),
    role,
    geometry: normalizedGeometry,
    style: normalizedStyle,
    ...(normalizedTransform === undefined
      ? {}
      : { transform: normalizedTransform }),
    ...(zIndex === undefined ? {} : { zIndex }),
    ...(normalizedText === undefined ? {} : { text: normalizedText }),
    ...(hitRegion === undefined ? {} : { hitRegion }),
    ...(clip === undefined ? {} : { clip }),
    ...(raw.assetId === undefined ? {} : { assetId: raw.assetId as string }),
  });
}

export function validateVectorParts(value: unknown): readonly VectorPart[] {
  if (!Array.isArray(value))
    invalid("INVALID_VECTOR_PARTS", "parts must be an array");
  return Object.freeze(value.map(normalizeVectorPart));
}

export function normalizeVectorParts(value: unknown): readonly VectorPart[] {
  return validateVectorParts(value);
}

// Keeps the compile-time pt-only contract explicit without accepting a font identity.
export function vectorTextPixels(part: VectorPart): number | undefined {
  return part.text === undefined ? undefined : ptToPx(part.text.fontSizePt);
}
