import {
  type VectorPart,
  normalizeVectorParts,
  type Point,
  type VectorStyle,
  type VectorGeometry,
  vectorTextPixels,
} from "../model/v1/vector-geometry.js";
import {
  assertSequenceNeoComplexPaintParts,
  sequenceNeoComplexPaintSvg,
  sequenceNeoComplexHostPaint,
} from "./sequence-neo-complex-paint-svg.js";
import {
  type FlowDetailRectangleLayoutPaint,
  readFlowDetailRectangleLayoutPaint,
} from "../model/flow-detail-rectangle-layout-paint.js";
import { type GraphJsonV1 } from "../domain/graph-json-v1/types.js";
import {
  type FlowLabelDomSnapshot,
  assertFlowLabelDomSnapshot,
  flowLabelDomTranslation,
} from "../model/flow-label-renderings.js";
import { sequenceNeoComplexPart } from "../model/v1/sequence-neo-complex-paint.js";
import { ptToPx } from "../model/v1/units.js";
import {
  serializeFlowDetailRectangleEffectPaint,
  flowDetailRectangleResourceScope,
} from "../model/flow-detail-rectangle-effects.js";
import {
  type SharedLayoutSnapshot,
  layoutKey,
  vectorPartsExtent,
} from "../model/v1/layout-snapshot.js";
import {
  type GeometryDiff,
  compareCriticalGeometry,
} from "./geometry-compare.js";
import { readShapeScale, scaledLabelAnchor } from "../shapes/shape-scale.js";
import { serializeFlowTaggedDocumentPaint } from "../model/flow-tagged-document-paint.js";
import { flowCommentShape } from "../model/v1/flow-comment-vector.js";
import {
  flowCommentRuntimeForComponent,
  flowCommentLabelMatrix,
  flowCommentPaintBounds,
  flowCommentMatrixAttribute,
} from "../model/flow-comment-runtime.js";
import { serializeFlowLabelDomTree } from "../model/flow-label-dom-tree.js";

export type SvgRenderMode = "browser" | "node";

/** Ephemeral host appearance; never part of GraphJson, VectorPart or layout. */
export interface SvgTextHostOptions {
  readonly fontFamily?: string;
  readonly fontWeight?: number;
  readonly whiteSpace?: "normal" | "pre";
}

export interface SvgPageOptions {
  readonly width: number;
  readonly height: number;
  readonly background?: string;
  /** Viewport origin (viewBox x). Defaults to 0; negative values add leading padding. */
  readonly x?: number;
  /** Viewport origin (viewBox y). Defaults to 0; negative values add leading padding. */
  readonly y?: number;
}

export interface SvgRenderOptions {
  readonly mode: SvgRenderMode;
  /**
   * Explicit canonical vector parts. Rendering never derives a second set of
   * business geometry from the snapshot; stale or tampered parts are reported
   * through `geometryDiff`.
   */
  readonly parts: readonly VectorPart[];
  readonly title?: string;
  readonly description?: string;
  readonly page?: SvgPageOptions;
  /** Physical viewport may differ from the page's SVG user-space viewBox. */
  readonly viewport?: Readonly<{ width: number; height: number }>;
  readonly textHost?: SvgTextHostOptions;
  /** Per-component host appearance. Never copied into snapshot or T37 parts. */
  readonly componentTextHosts?: Readonly<Record<string, SvgTextHostOptions>>;
  /** Explicit target-local complete labels, bound to the source graph. */
  readonly flowLabelDom?: Readonly<{
    graph: GraphJsonV1;
    snapshot: FlowLabelDomSnapshot;
  }>;
  readonly componentLabels?: Readonly<Record<string, string>>;
  readonly connectionLabels?: Readonly<Record<string, string>>;
  readonly componentStyles?: Readonly<
    Record<
      string,
      Readonly<Pick<VectorStyle, "fill" | "stroke" | "strokeWidth" | "opacity">>
    >
  >;
  readonly connectionStyles?: Readonly<
    Record<
      string,
      Readonly<Pick<VectorStyle, "stroke" | "strokeWidth" | "opacity">>
    >
  >;
  readonly tolerance?: number;
}

export interface SvgRenderResult {
  readonly markup: string;
  readonly geometryHash: string;
  readonly parts: readonly VectorPart[];
  readonly documentId: string;
  readonly revision: number;
  readonly contentHash: string;
  readonly mode: SvgRenderMode;
  readonly geometryDiff: GeometryDiff;
}

export interface SharedLayoutVectorPartsOptions {
  readonly componentLabels?: Readonly<Record<string, string>>;
  readonly connectionLabels?: Readonly<Record<string, string>>;
}

/**
 * Returns the frozen snapshot's canonical T37 parts. Labels are display-only
 * overrides on existing text parts; no business geometry is recomputed here.
 */
export function sharedLayoutVectorParts(
  snapshot: SharedLayoutSnapshot,
  options: SharedLayoutVectorPartsOptions = {},
): readonly VectorPart[] {
  assertSnapshot(snapshot);
  if (!Array.isArray(snapshot.parts))
    throw new Error("INVALID_SVG_OPTION: snapshot.parts must be an array");
  const parts = snapshot.parts.map((part) => {
    if (part.text === undefined) return part;
    const label =
      part.role === "connection.label"
        ? options.connectionLabels?.[part.componentId]
        : options.componentLabels?.[part.componentId];
    if (label === undefined || label === part.text.content) return part;
    return Object.freeze({
      ...part,
      text: Object.freeze({ ...part.text, content: label }),
    });
  });
  return normalizeVectorParts(parts);
}

const DEFAULT_FILL = "#ffffff";

const DEFAULT_STROKE = "#334155";

const DEFAULT_TEXT = "#0f172a";

const DEFAULT_CONNECTION = "#475569";

const DEFAULT_PORT_FILL = "#ffffff";

const SAFE_COLOR =
  /^(?:#[0-9a-f]{3,8}|(?:rgb|rgba|hsl|hsla)\([0-9.,%+\-\s]+\)|(?:transparent|currentColor|[a-z]{3,20}))$/i;

function validColor(value: unknown, fallback: string): string {
  return typeof value === "string" && SAFE_COLOR.test(value.trim())
    ? value.trim()
    : fallback;
}

function positive(value: unknown, name: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new Error(
      `INVALID_SVG_OPTION: ${name} must be a finite positive number`,
    );
  }
  return value;
}

function assertSnapshot(snapshot: SharedLayoutSnapshot): void {
  if (!snapshot || typeof snapshot !== "object")
    throw new Error("INVALID_SVG_OPTION: snapshot is required");
  if (
    typeof snapshot.documentId !== "string" ||
    snapshot.documentId.length === 0
  )
    throw new Error("INVALID_SVG_OPTION: snapshot.documentId is required");
  if (!Number.isSafeInteger(snapshot.revision) || snapshot.revision < 0)
    throw new Error(
      "INVALID_SVG_OPTION: snapshot.revision must be a non-negative integer",
    );
  if (
    snapshot.unit?.unit !== "px" ||
    typeof snapshot.unit.scale !== "number" ||
    !Number.isFinite(snapshot.unit.scale) ||
    snapshot.unit.scale <= 0
  ) {
    throw new Error("INVALID_SVG_OPTION: snapshot must use the px unit");
  }
  if (
    !Array.isArray(snapshot.components) ||
    !Array.isArray(snapshot.connections) ||
    !Array.isArray(snapshot.parts)
  ) {
    throw new Error("INVALID_SVG_OPTION: snapshot parts are required");
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function textHostAttributes(host?: SvgTextHostOptions): string {
  if (!host) return "";
  if (
    host.fontFamily !== undefined &&
    (typeof host.fontFamily !== "string" ||
      !host.fontFamily.trim() ||
      /[\u0000-\u001f]/.test(host.fontFamily))
  ) {
    throw new Error(
      "INVALID_SVG_OPTION: textHost.fontFamily must be a non-empty single-line string",
    );
  }
  if (
    host.whiteSpace !== undefined &&
    host.whiteSpace !== "normal" &&
    host.whiteSpace !== "pre"
  )
    throw new Error("INVALID_SVG_OPTION: invalid textHost.whiteSpace");
  if (
    host.fontWeight !== undefined &&
    (typeof host.fontWeight !== "number" ||
      !Number.isFinite(host.fontWeight) ||
      host.fontWeight < 100 ||
      host.fontWeight > 900)
  )
    throw new Error("INVALID_SVG_OPTION: invalid textHost.fontWeight");
  return (
    (host.fontFamily === undefined
      ? ""
      : ` font-family="${escapeXml(host.fontFamily)}"`) +
    (host.fontWeight === undefined ? "" : ` font-weight="${host.fontWeight}"`) +
    (host.whiteSpace === undefined
      ? ""
      : ` style="white-space:${host.whiteSpace}"`)
  );
}

function stableNumber(value: number): number {
  if (!Number.isFinite(value))
    throw new Error("INVALID_SVG_GEOMETRY: coordinates must be finite");
  return Math.abs(value) < 1e-9 ? 0 : Number(value.toFixed(6));
}

function number(value: number): string {
  return String(stableNumber(value));
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function stylePart(
  part: VectorPart,
  override:
    | Readonly<Pick<VectorStyle, "fill" | "stroke" | "strokeWidth" | "opacity">>
    | undefined,
  fallbackFill: string,
  fallbackStroke: string,
): VectorStyle {
  return Object.freeze({
    ...part.style,
    fill: validColor(override?.fill ?? part.style.fill, fallbackFill),
    stroke: validColor(override?.stroke ?? part.style.stroke, fallbackStroke),
    strokeWidth:
      typeof override?.strokeWidth === "number" &&
      Number.isFinite(override.strokeWidth) &&
      override.strokeWidth >= 0
        ? override.strokeWidth
        : (part.style.strokeWidth ?? 1),
    opacity:
      typeof override?.opacity === "number" &&
      Number.isFinite(override.opacity) &&
      override.opacity >= 0 &&
      override.opacity <= 1
        ? override.opacity
        : (part.style.opacity ?? 1),
  });
}

function applyHostStyles(
  parts: readonly VectorPart[],
  options: SvgRenderOptions,
): readonly VectorPart[] {
  return Object.freeze(
    parts.map((part) => {
      // Official scene groups deliberately inherit paint from their own leaves.
      // Editor defaults must not add a new painted fill/stroke to those groups.
      if (
        part.role.startsWith("mermaid.native.") &&
        options.componentStyles?.[part.componentId] === undefined
      )
        return part;
      if (part.role === "connection.route") {
        return Object.freeze({
          ...part,
          style: stylePart(
            part,
            options.connectionStyles?.[part.componentId],
            "none",
            DEFAULT_CONNECTION,
          ),
        });
      }
      if (part.role.startsWith("connection.class-marker.")) {
        const override = options.connectionStyles?.[part.componentId];
        const repaint = (child: VectorPart): VectorPart => ({
          ...child,
          ...(child.role.endsWith(".contour")
            ? {
                style: {
                  ...child.style,
                  stroke: override?.stroke ?? child.style.stroke,
                  fill:
                    child.style.fill === "none"
                      ? "none"
                      : (override?.stroke ?? child.style.fill),
                },
              }
            : {}),
          ...(child.geometry.kind === "group"
            ? {
                geometry: {
                  ...child.geometry,
                  children: child.geometry.children.map(repaint),
                },
              }
            : {}),
        });
        return Object.freeze({
          ...repaint(part),
          style: stylePart(
            part,
            {
              stroke: override?.stroke,
              opacity: override?.opacity,
              fill:
                part.style.fill === "none"
                  ? "none"
                  : (override?.stroke ?? part.style.fill),
            },
            "none",
            DEFAULT_CONNECTION,
          ),
        });
      }
      if (
        part.role === "connection.label" ||
        part.role === "connection.label.background"
      )
        return part;
      if (part.role === "port.marker") return part;
      const fallbackFill =
        part.role === "component.text" ? DEFAULT_TEXT : DEFAULT_FILL;
      const neo = sequenceNeoComplexHostPaint(
        part,
        options.componentStyles?.[part.componentId],
        (source, override) => stylePart(source, override, fallbackFill, "none"),
      );
      if (neo) return neo;
      return Object.freeze({
        ...part,
        style: stylePart(
          part,
          options.componentStyles?.[part.componentId],
          fallbackFill,
          "none",
        ),
      });
    }),
  );
}

function geometryHash(
  parts: readonly VectorPart[],
  snapshot: SharedLayoutSnapshot,
): string {
  const canonical = parts.map((part) => ({
    componentId: part.componentId,
    objectId: part.objectId,
    portId: part.portId,
    role: part.role,
    geometry: part.geometry,
    ...(part.text ? { text: part.text } : {}),
    ...(part.transform ? { transform: part.transform } : {}),
    ...(part.zIndex === undefined ? {} : { zIndex: part.zIndex }),
  }));
  const input = JSON.stringify({
    documentId: snapshot.documentId,
    revision: snapshot.revision,
    parts: canonical,
  });
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a32:${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

/** Preserve pinned Filled Circle and Notched Pentagon coordinates and their
 * ancestor transforms. Other shapes retain their serialization policy. */
function sequenceControlMarkerRole(role: string): boolean {
  return /^participant(?:\.footer)?\.control-marker(?:\.(?:viewport\.stroke-width|contour))?$/.test(
    role,
  );
}

function flowCommentRole(role: string): boolean {
  return /^flowchart\.(?:comment|brace|brace-r|braces|bang)\./.test(role);
}

function filledCircleBody(role: string): boolean {
  return (
    role === "flowchart.filled-circle.body" ||
    role === "flowchart.filled-circle.body.fill" ||
    role === "flowchart.filled-circle.body.stroke"
  );
}

function sampledContourBody(role: string): boolean {
  return /^flowchart\.sampled-contour\.body(?:\.(?:fill|stroke))?$/.test(role);
}

function needsExactTransform(part: VectorPart): boolean {
  if (sampledContourBody(part.role)) return true;
  if (sequenceNeoComplexPart(part)) return true;
  if (flowCommentRole(part.role)) return true;
  if (part.role.startsWith("flowchart.detail-rectangle.")) return true;
  if (part.role.startsWith("connection.class-marker.")) return true;
  return (
    sequenceControlMarkerRole(part.role) ||
    /^(?:participant(?:\.footer)?\.(?:body|cap|collection|symbol(?:\.vertical)?|outline\..+)|actor(?:\.footer)?\.(?:head|figure|arms|leg\.(?:left|right)))$/.test(
      part.role,
    ) ||
    part.role.startsWith("message.arrow") ||
    filledCircleBody(part.role) ||
    part.role === "flowchart.notched-pentagon.body" ||
    part.role === "flowchart.tagged-document.body" ||
    part.role === "flowchart.tagged-document.tag" ||
    (part.geometry.kind === "group" &&
      part.geometry.children.some(needsExactTransform))
  );
}

function exactCoordinate(value: number): string {
  if (!Number.isFinite(value))
    throw new Error("INVALID_SVG_GEOMETRY: coordinates must be finite");
  return String(value);
}

function transformAttribute(part: VectorPart): string {
  const number = needsExactTransform(part)
    ? exactCoordinate
    : (value: number) => String(stableNumber(value));
  const transform = part.transform;
  if (!transform) return "";
  const operations: string[] = [];
  if (transform.rotationDegrees)
    operations.push(`rotate(${number(transform.rotationDegrees)})`);
  if (transform.translateX || transform.translateY)
    operations.push(
      `translate(${number(transform.translateX ?? 0)} ${number(transform.translateY ?? 0)})`,
    );
  if (transform.scaleX !== undefined || transform.scaleY !== undefined)
    operations.push(
      `scale(${number(transform.scaleX ?? 1)} ${number(transform.scaleY ?? 1)})`,
    );
  return operations.length ? ` transform="${operations.join(" ")}"` : "";
}

function styleAttributes(
  style: VectorStyle,
  fallbackFill: string,
  fallbackStroke: string,
  number: (value: number) => string = (value) => String(stableNumber(value)),
): string {
  const fill = validColor(style.fill, fallbackFill);
  const stroke = validColor(style.stroke, fallbackStroke);
  const strokeWidth = style.strokeWidth ?? 1;
  const opacity = style.opacity ?? 1;
  const dash = style.dashArray
    ? ` stroke-dasharray="${style.dashArray.map(number).join(" ")}"`
    : "";
  const cap = style.lineCap ? ` stroke-linecap="${style.lineCap}"` : "";
  const join = style.lineJoin ? ` stroke-linejoin="${style.lineJoin}"` : "";
  return ` fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${number(strokeWidth)}" opacity="${number(opacity)}"${dash}${cap}${join}`;
}

export function pathData(
  geometry: Extract<VectorGeometry, { kind: "path" }>,
  number: (value: number) => string = (value) => String(stableNumber(value)),
): string {
  return geometry.commands
    .map((command) => {
      switch (command.kind) {
        case "move":
          return `M ${number(command.x)} ${number(command.y)}`;
        case "line":
          return `L ${number(command.x)} ${number(command.y)}`;
        case "cubic":
          return `C ${number(command.x1)} ${number(command.y1)} ${number(command.x2)} ${number(command.y2)} ${number(command.x)} ${number(command.y)}`;
        case "arc":
          return `A ${number(command.rx)} ${number(command.ry)} ${number(command.rotation)} ${command.largeArc ? 1 : 0} ${command.sweep ? 1 : 0} ${number(command.x)} ${number(command.y)}`;
        case "close":
          return "Z";
      }
    })
    .join(" ");
}

function ellipsePoint(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angle: number,
): Point {
  return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
}

function arcPathData(
  geometry: Extract<VectorGeometry, { kind: "arc" }>,
  number: (value: number) => string = (value) => String(stableNumber(value)),
): string {
  const start = ellipsePoint(
    geometry.cx,
    geometry.cy,
    geometry.rx,
    geometry.ry,
    geometry.startAngle,
  );
  const end = ellipsePoint(
    geometry.cx,
    geometry.cy,
    geometry.rx,
    geometry.ry,
    geometry.endAngle,
  );
  const delta = Math.abs(geometry.endAngle - geometry.startAngle);
  return `M ${number(start.x)} ${number(start.y)} A ${number(geometry.rx)} ${number(geometry.ry)} 0 ${delta > Math.PI ? 1 : 0} ${geometry.endAngle >= geometry.startAngle ? 1 : 0} ${number(end.x)} ${number(end.y)}`;
}

function geometryMarkup(
  geometry: VectorGeometry,
  part: VectorPart,
  index: string | number,
  textHost?: SvgTextHostOptions,
  componentTextHosts?: SvgRenderOptions["componentTextHosts"],
  flow?: FlowDomRenderContext,
): string {
  const neo = sequenceNeoComplexPaintSvg(part);
  if (neo !== undefined) return neo;
  // Sequence cylinders/control markers contain recurring and trigonometric
  // coordinates. Six-decimal serialization breaks the strict 1e-7 geometry
  // gate. Preserve their canonical doubles without changing other families.
  const sequenceContour =
    sequenceControlMarkerRole(part.role) ||
    /^(?:participant(?:\.footer)?\.(?:body|cap|collection|symbol(?:\.vertical)?|outline\..+)|actor(?:\.footer)?\.(?:head|figure|arms|leg\.(?:left|right)))$/.test(
      part.role,
    );
  const number =
    sequenceContour ||
    flowCommentRole(part.role) ||
    part.role.startsWith("flowchart.detail-rectangle.") ||
    part.role.startsWith("message.arrow") ||
    part.role.startsWith("connection.class-marker.") ||
    (part.role === "connection.route" &&
      flow?.classConnections?.has(part.componentId))
      ? exactCoordinate
      : (value: number) => String(stableNumber(value));
  switch (geometry.kind) {
    case "rect": {
      const radius =
        geometry.rx === undefined ? "" : ` rx="${number(geometry.rx)}"`;
      const radiusY =
        geometry.ry === undefined ? "" : ` ry="${number(geometry.ry)}"`;
      // Keep the datastore dash cycle in local coordinates. Adding the page offset
      // to the rect before stroking can round a seam past the corner in Chromium.
      const localDash =
        part.role.startsWith("flowchart.detail-rectangle.") &&
        part.style.dashArray?.length;
      const placement = localDash
        ? `x="0" y="0" transform="translate(${number(geometry.x)} ${number(geometry.y)})"`
        : `x="${number(geometry.x)}" y="${number(geometry.y)}"`;
      return `<rect ${placement} width="${number(geometry.width)}" height="${number(geometry.height)}"${radius}${radiusY} data-graphjson-geometry="bounds"/>`;
    }
    case "ellipse":
      return geometry.rx === geometry.ry
        ? `<circle cx="${number(geometry.cx)}" cy="${number(geometry.cy)}" r="${number(geometry.rx)}" data-graphjson-geometry="${part.role === "port.marker" ? "port" : "ellipse"}"/>`
        : `<ellipse cx="${number(geometry.cx)}" cy="${number(geometry.cy)}" rx="${number(geometry.rx)}" ry="${number(geometry.ry)}" data-graphjson-geometry="ellipse"/>`;
    case "path": {
      const [start, arc] = geometry.commands;
      if (
        sampledContourBody(part.role) &&
        start?.kind === "move" &&
        geometry.commands.at(-1)?.kind === "close"
      ) {
        // Preserve the closed editable path. Only the SVG stroke returns to the
        // start via a line, matching the two butt caps in Canvas and Node SVG.
        const commands = [
          ...geometry.commands.slice(0, -1),
          { kind: "line" as const, x: start.x, y: start.y },
        ];
        return `<path d="${pathData({ ...geometry, commands }, exactCoordinate)}" fill-rule="${geometry.fillRule ?? "nonzero"}" data-graphjson-geometry="path"/>`;
      }
      // Chrome resolves endpoint arcs in single precision. Keep Neo cylinders
      // at their glyph-local Y before applying the page offset; otherwise even
      // translating a queue vertically can change its apparent width.
      if (
        /^participant(?:\.footer)?\.(body|cap)$/.test(part.role) &&
        part.transform?.translateX !== undefined &&
        start?.kind === "move" &&
        arc?.kind === "arc" &&
        !geometry.commands.some((c) => c.kind === "cubic")
      ) {
        const vertical = arc.x === start.x;
        const offsetY = start.y - (vertical ? arc.ry : 0);
        const offsetX =
          vertical && part.transform.translateY === -arc.ry
            ? (flow?.sequenceOrigins?.get(part.componentId) ?? 0)
            : 0;
        const commands = geometry.commands.map((c) =>
          c.kind === "close" ? c : { ...c, x: c.x - offsetX, y: c.y - offsetY },
        );
        return `<path transform="translate(${number(offsetX)} ${number(offsetY)})" d="${pathData({ ...geometry, commands }, number)}" fill-rule="${geometry.fillRule ?? "nonzero"}" data-graphjson-geometry="path"/>`;
      }
      return `<path d="${pathData(geometry, filledCircleBody(part.role) ? exactCoordinate : number)}" fill-rule="${geometry.fillRule ?? "nonzero"}" data-graphjson-geometry="path"/>`;
    }
    case "polyline": {
      const exact =
        part.role === "flowchart.lined-rectangle.frame" &&
        flow?.preciseBodies.has(part.componentId);
      return `<polyline points="${geometry.points.map((point) => (exact ? `${point.x},${point.y}` : `${number(point.x)},${number(point.y)}`)).join(" ")}" data-graphjson-geometry="route"/>`;
    }
    case "polygon": {
      // Captured Card/Lined labels use exact measured transforms. Rounding their
      // associated body alone shifts the center relative to those labels.
      const exact =
        part.role === "flowchart.notched-pentagon.body" ||
        part.role === "flowchart.tagged-document.body" ||
        part.role === "flowchart.tagged-document.tag" ||
        (part.role === "flowchart.polygon.body" &&
          flow?.preciseBodies.has(part.componentId));
      return `<polygon points="${geometry.points.map((point) => (exact ? `${point.x},${point.y}` : `${number(point.x)},${number(point.y)}`)).join(" ")}" data-graphjson-geometry="polygon"/>`;
    }
    case "arc":
      return `<path d="${arcPathData(geometry, number)}" data-graphjson-geometry="arc"/>`;
    case "cubic-bezier":
      return `<path d="M ${number(geometry.start.x)} ${number(geometry.start.y)} C ${number(geometry.control1.x)} ${number(geometry.control1.y)} ${number(geometry.control2.x)} ${number(geometry.control2.y)} ${number(geometry.end.x)} ${number(geometry.end.y)}" data-graphjson-geometry="cubic"/>`;
    case "text": {
      const text = part.text!;
      const box = `<rect data-graphjson-role="text-box" x="${number(geometry.x)}" y="${number(geometry.y)}" width="${number(geometry.width)}" height="${number(geometry.height)}" fill="transparent" stroke="none" pointer-events="none"/>`;
      const weight =
        text.fontWeight === undefined
          ? ""
          : ` font-weight="${number(text.fontWeight)}"`;
      const fontStyle =
        text.fontStyle === undefined ? "" : ` font-style="${text.fontStyle}"`;
      const decoration =
        text.textDecoration === undefined
          ? ""
          : ` text-decoration="${text.textDecoration}"`;
      // SVG text's UA white-space rule can override an inherited root value.
      const whiteSpace =
        textHost?.whiteSpace === undefined
          ? ""
          : ` style="white-space:${textHost.whiteSpace}"`;
      const hostFont = textHostAttributes({
        fontFamily: text.fontFamily ?? textHost?.fontFamily,
        fontWeight:
          text.fontWeight === undefined ? textHost?.fontWeight : undefined,
      });
      const x =
        geometry.x +
        (text.textAlign === "center"
          ? geometry.width / 2
          : text.textAlign === "right"
            ? geometry.width
            : 0);
      const anchor =
        text.textAlign === undefined
          ? ""
          : ` text-anchor="${text.textAlign === "center" ? "middle" : text.textAlign === "right" ? "end" : "start"}"`;
      const y =
        geometry.y +
        geometry.height * (text.baseline === "alphabetic" ? 1 : 0.5);
      const lines = text.lines ?? [text.content];
      const content =
        lines.length === 1
          ? escapeXml(lines[0]!)
          : lines
              .map(
                (line, index) =>
                  `<tspan x="${number(x)}" y="${number(y + (index - (lines.length - 1) / 2) * text.lineHeight!)}">${escapeXml(line)}</tspan>`,
              )
              .join("");
      return `${box}<text x="${number(x)}" y="${number(y)}"${anchor} dominant-baseline="${text.baseline ?? "middle"}" font-size="${number(vectorTextPixels(part) ?? ptToPx(text.fontSizePt))}px"${weight}${fontStyle}${decoration}${hostFont}${whiteSpace} data-graphjson-geometry="text">${content}</text>`;
    }
    case "group":
      return `<g${transformAttribute({ ...part, transform: geometry.transform })}>${geometry.children.map((child, childIndex) => renderPart(child, `${index}-${childIndex}`, textHost, componentTextHosts, flow)).join("")}</g>`;
    case "image":
      return `<image x="${number(geometry.x)}" y="${number(geometry.y)}" width="${number(geometry.width)}" height="${number(geometry.height)}" preserveAspectRatio="${geometry.fit ?? "contain"}" data-graphjson-geometry="image"/>`;
  }
}

interface ClipDefinition {
  readonly id: string;
  readonly path: string;
}

/** Content-scoped IDs prevent sibling inline SVGs resolving each other's clips. */
function clipNamespace(parts: readonly VectorPart[]): string {
  const content = JSON.stringify(parts);
  let hash = 0xcbf29ce484222325n;
  for (let i = 0; i < content.length; i++)
    hash = BigInt.asUintN(
      64,
      (hash ^ BigInt(content.charCodeAt(i))) * 0x100000001b3n,
    );
  return hash.toString(16);
}

function clipDefinition(
  part: VectorPart,
  index: string | number,
): ClipDefinition | undefined {
  if (!part.clip) return undefined;
  return {
    id: `graphjson-clip-${index}`,
    path: pathData(
      part.clip,
      part.role.startsWith("message.arrow") ||
        sequenceControlMarkerRole(part.role)
        ? exactCoordinate
        : undefined,
    ),
  };
}

interface FlowDomRenderContext {
  readonly markup: ReadonlyMap<string, string>;
  readonly bodies: ReadonlyMap<string, string>;
  readonly rendered: Set<string>;
  readonly preciseBodies: ReadonlySet<string>;
  readonly detailEffects?: ReadonlyMap<string, FlowDetailRectangleLayoutPaint>;
  readonly detailEffectScope?: string;
  readonly detailTags?: ReadonlyMap<string, VectorPart>;
  readonly sequenceOrigins?: ReadonlyMap<string, number>;
  readonly classConnections?: ReadonlySet<string>;
  readonly classRoutes?: ReadonlyMap<string, readonly Point[]>;
}

function vectorRenderContext(
  parts: readonly VectorPart[],
  context?: FlowDomRenderContext,
): FlowDomRenderContext | undefined {
  const ids = new Set(
    parts
      .filter((part) => part.role.startsWith("connection.class-marker."))
      .map((part) => part.componentId),
  );
  const routes = new Map<string, readonly Point[]>();
  for (const part of parts)
    if (part.role === "connection.route" && ids.has(part.componentId)) {
      if (part.geometry.kind === "polyline")
        routes.set(part.componentId, part.geometry.points);
      else if (part.geometry.kind === "path" && part.geometry.open)
        routes.set(
          part.componentId,
          part.geometry.commands.filter((command) => command.kind !== "close"),
        );
    }
  // The direct layout's first label box spans its participant column, not
  // the measured text. Use its left edge as the diagram-local X origin.
  const sequenceOrigins = new Map<string, number>();
  for (const part of parts) {
    if (
      (part.role === "participant.label" || part.role === "actor.label") &&
      part.geometry.kind === "text" &&
      !part.transform &&
      !sequenceOrigins.has(part.componentId)
    )
      sequenceOrigins.set(part.componentId, part.geometry.x);
  }
  if (!ids.size && !sequenceOrigins.size) return context;
  return {
    ...(context ?? {
      markup: new Map(),
      bodies: new Map(),
      rendered: new Set(),
      preciseBodies: new Set(),
    }),
    classConnections: ids,
    classRoutes: routes,
    sequenceOrigins,
  };
}

/** A Sequence marker remains an ordinary traversable local group in shared
 * geometry. SVG can honor its viewport directly instead of approximating native
 * marker clipping with an antialiased clipPath around flattened world vertices.
 * Read only the exact producer structure; edited or unrelated groups keep their
 * generic rendering path and are never silently repaired. */
function sequenceMarkerMarkup(
  part: VectorPart,
  index: string | number,
): string | undefined {
  const control = /^participant(?:\.footer)?\.control-marker$/.test(part.role);
  if (
    (part.role !== "message.arrow" && !control) ||
    part.clip ||
    part.geometry.kind !== "group" ||
    part.geometry.children.length !== 1
  )
    return undefined;
  const markerRole = part.role;
  const position = part.transform,
    rotation = part.geometry.transform;
  if (
    !position ||
    Object.keys(position).some(
      (k) => k !== "translateX" && k !== "translateY",
    ) ||
    !rotation ||
    Object.keys(rotation).some((k) => k !== "rotationDegrees")
  )
    return undefined;
  const viewport = part.geometry.children[0]!;
  if (
    !(
      control
        ? [markerRole + ".viewport.stroke-width"]
        : ["message.arrow.viewport", "message.arrow.viewport.stroke-width"]
    ).includes(viewport.role) ||
    viewport.geometry.kind !== "group" ||
    viewport.geometry.children.length !== 1
  )
    return undefined;
  if (
    viewport.style.fill !== "none" ||
    viewport.style.stroke !== "none" ||
    Object.keys(viewport.style).some((k) => k !== "fill" && k !== "stroke")
  )
    return undefined;
  const scale = viewport.transform?.scaleX,
    reference = viewport.geometry.transform,
    clip = viewport.clip;
  if (
    scale === undefined ||
    scale <= 0 ||
    viewport.transform?.scaleY !== scale ||
    Object.keys(viewport.transform).some(
      (k) => k !== "scaleX" && k !== "scaleY",
    ) ||
    !reference ||
    Object.keys(reference).some(
      (k) => k !== "translateX" && k !== "translateY",
    ) ||
    !clip ||
    clip.open ||
    clip.commands.length !== 5
  )
    return undefined;
  const x = reference.translateX ?? 0,
    y = reference.translateY ?? 0;
  const [a, b, c, d, e] = clip.commands;
  if (
    a?.kind !== "move" ||
    b?.kind !== "line" ||
    c?.kind !== "line" ||
    d?.kind !== "line" ||
    e?.kind !== "close" ||
    a.x !== x ||
    a.y !== y ||
    b.y !== y ||
    c.x !== b.x ||
    d.x !== x ||
    d.y !== c.y ||
    b.x <= x ||
    c.y <= y
  )
    return undefined;
  const contour = viewport.geometry.children[0]!;
  if (
    contour.role !== markerRole + ".contour" ||
    contour.transform ||
    contour.clip ||
    contour.geometry.kind === "group"
  )
    return undefined;
  if (
    control &&
    [viewport, contour].some(
      (child) =>
        child.componentId !== part.componentId ||
        child.objectId !== part.objectId,
    )
  )
    return undefined;
  const id = `graphjson-marker-${index}`,
    tx = position.translateX ?? 0,
    ty = position.translateY ?? 0;
  const body = renderPart(contour, `${index}-contour`);
  if (control)
    return `<defs><marker id="${id}" refX="${exactCoordinate(-x)}" refY="${exactCoordinate(-y)}" markerUnits="strokeWidth" markerWidth="${exactCoordinate(b.x - x)}" markerHeight="${exactCoordinate(c.y - y)}" orient="${exactCoordinate(rotation.rotationDegrees ?? 0)}">${body}</marker></defs><line x1="0" y1="0" x2="0" y2="0" transform="translate(${exactCoordinate(tx)} ${exactCoordinate(ty)})" stroke="none" fill="none" stroke-width="${exactCoordinate(scale)}" marker-end="url(#${id})"/>`;
  return `<defs><marker id="${id}" refX="${exactCoordinate(-x * scale)}" refY="${exactCoordinate(-y * scale)}" markerUnits="userSpaceOnUse" markerWidth="${exactCoordinate((b.x - x) * scale)}" markerHeight="${exactCoordinate((c.y - y) * scale)}" orient="${exactCoordinate(rotation.rotationDegrees ?? 0)}"><g transform="scale(${exactCoordinate(scale)})">${body}</g></marker></defs><path d="M ${exactCoordinate(tx - 1)} ${exactCoordinate(ty)} L ${exactCoordinate(tx)} ${exactCoordinate(ty)}" stroke="none" fill="none" marker-end="url(#${id})"/>`;
}

/** Reconstruct only the explicit local marker viewport, never a marker guessed
 * from approximately matching world coordinates. Changed structures retain the
 * generic group/clip renderer and their actual authored geometry. */
function classMarkerMarkup(
  part: VectorPart,
  index: string | number,
  context?: FlowDomRenderContext,
): string | undefined {
  if (
    !/^connection\.class-marker\.(?:start|end)$/.test(part.role) ||
    part.clip ||
    part.geometry.kind !== "group" ||
    part.geometry.children.length !== 1
  )
    return undefined;
  const plainPart = (child: VectorPart, extra: readonly string[] = []) =>
    Object.keys(child).every((k) =>
      ["componentId", "role", "geometry", "style", ...extra].includes(k),
    );
  if (!plainPart(part, ["transform", "zIndex"])) return undefined;
  const position = part.transform,
    rotation = part.geometry.transform;
  if (
    !position ||
    Object.keys(position).some(
      (k) => k !== "translateX" && k !== "translateY",
    ) ||
    !rotation ||
    Object.keys(rotation).some((k) => k !== "rotationDegrees")
  )
    return undefined;
  const viewport = part.geometry.children[0]!,
    role = part.role;
  const inert = (child: VectorPart) =>
    child.style.fill === "none" &&
    child.style.stroke === "none" &&
    Object.keys(child.style).every((k) => k === "fill" || k === "stroke");
  if (
    !plainPart(viewport, ["transform", "clip"]) ||
    viewport.role !== role + ".viewport" ||
    viewport.componentId !== part.componentId ||
    !inert(viewport) ||
    viewport.geometry.kind !== "group" ||
    viewport.geometry.children.length !== 1
  )
    return undefined;
  const scale = viewport.transform?.scaleX,
    reference = viewport.geometry.transform,
    clip = viewport.clip;
  if (
    scale === undefined ||
    scale <= 0 ||
    viewport.transform?.scaleY !== scale ||
    Object.keys(viewport.transform).some(
      (k) => k !== "scaleX" && k !== "scaleY",
    ) ||
    !reference ||
    Object.keys(reference).some(
      (k) => k !== "translateX" && k !== "translateY",
    ) ||
    !clip ||
    clip.open ||
    clip.fillRule ||
    clip.commands.length !== 5
  )
    return undefined;
  const x = reference.translateX ?? 0,
    y = reference.translateY ?? 0,
    [a, b, c, d, e] = clip.commands;
  if (
    a?.kind !== "move" ||
    b?.kind !== "line" ||
    c?.kind !== "line" ||
    d?.kind !== "line" ||
    e?.kind !== "close" ||
    a.x !== x ||
    a.y !== y ||
    b.y !== y ||
    c.x !== b.x ||
    d.x !== x ||
    d.y !== c.y ||
    b.x <= x ||
    c.y <= y
  )
    return undefined;
  let contour = viewport.geometry.children[0]!,
    viewBox = "",
    referenceX = -x * scale,
    referenceY = -y * scale;
  if (contour.role === role + ".viewbox") {
    const view = contour,
      offset = view.transform;
    if (
      !plainPart(view, ["transform"]) ||
      view.componentId !== part.componentId ||
      !inert(view) ||
      view.clip ||
      view.geometry.kind !== "group" ||
      view.geometry.transform ||
      view.geometry.children.length !== 1 ||
      !offset ||
      Object.keys(offset).some(
        (k) => k !== "translateX" && k !== "translateY",
      ) ||
      offset.translateX !== 0 ||
      offset.translateY !== 7 ||
      b.x - x !== 20 ||
      c.y - y !== 28
    )
      return undefined;
    viewBox = ' viewBox="0 0 20 14"';
    referenceX = -x;
    referenceY = -y - offset.translateY;
    contour = view.geometry.children[0]!;
  }
  if (
    !plainPart(contour) ||
    contour.role !== role + ".contour" ||
    contour.componentId !== part.componentId ||
    contour.transform ||
    contour.clip ||
    !["path", "polygon"].includes(contour.geometry.kind)
  )
    return undefined;
  const id = `graphjson-class-marker-${index}`,
    tx = position.translateX ?? 0,
    ty = position.translateY ?? 0;
  const body = renderPart(contour, `${index}-contour`);
  const scaledBody = viewBox
    ? body
    : `<g transform="scale(${exactCoordinate(scale)})">${body}</g>`;
  let orientation = exactCoordinate(rotation.rotationDegrees ?? 0);
  let host = `<path d="M ${exactCoordinate(tx - 1)} ${exactCoordinate(ty)} L ${exactCoordinate(tx)} ${exactCoordinate(ty)}" stroke="none" fill="none" marker-end="url(#${id})"/>`;
  const route = context?.classRoutes?.get(part.componentId),
    start = role.endsWith(".start");
  if (route?.length) {
    const anchor = start ? route[0]! : route.at(-1)!;
    const neighbor = (
      start ? route.slice(1) : route.slice(0, -1).reverse()
    ).find((point) => point.x !== anchor.x || point.y !== anchor.y);
    // SVG's auto-orient uses the original tangent internally. Converting that
    // angle through degrees can change rasterization by one channel. Associate
    // only exact producer placement with its route; edited placements retain
    // their own explicit position/orientation and are never moved back.
    if (
      neighbor &&
      anchor.x === tx &&
      anchor.y === ty &&
      (Math.atan2(
        start ? neighbor.y - anchor.y : anchor.y - neighbor.y,
        start ? neighbor.x - anchor.x : anchor.x - neighbor.x,
      ) *
        180) /
        Math.PI ===
        rotation.rotationDegrees
    ) {
      orientation = "auto";
      host = `<polyline points="${route.map((point) => `${exactCoordinate(point.x)},${exactCoordinate(point.y)}`).join(" ")}" stroke="none" fill="none" marker-${start ? "start" : "end"}="url(#${id})"/>`;
    }
  }
  return `<defs><marker id="${id}" refX="${exactCoordinate(referenceX)}" refY="${exactCoordinate(referenceY)}" markerUnits="userSpaceOnUse" markerWidth="${exactCoordinate((b.x - x) * scale)}" markerHeight="${exactCoordinate((c.y - y) * scale)}" orient="${orientation}"${viewBox}>${scaledBody}</marker></defs>${host}`;
}

function renderPart(
  part: VectorPart,
  index: string | number,
  textHost?: SvgTextHostOptions,
  componentTextHosts?: SvgRenderOptions["componentTextHosts"],
  flow?: FlowDomRenderContext,
): string {
  const detailEffect = flow?.detailEffects?.get(part.componentId);
  if (detailEffect && part.role === "flowchart.detail-rectangle.tag") return "";
  const official = flow?.markup.get(part.componentId);
  const body = flow?.bodies.get(part.componentId);
  if (
    official !== undefined &&
    part.role === "flowchart.detail-rectangle.tag" &&
    flow?.detailTags?.has(part.componentId)
  )
    return "";
  if (body !== undefined && part.role === "flowchart.tagged-document.tag")
    return "";
  if (
    official !== undefined &&
    (part.role === "flowchart.polygon.label" ||
      part.role === "flowchart.detail-rectangle.label")
  )
    return "";
  // These factories emit label slots after their complete multipart body.
  // Replace the first slot as a whole; subsequent plain-text lines are inert.
  const capturedLabelSlot =
    official !== undefined &&
    /^flowchart\.(?:symbol|sampled-contour|storage-detail|wave-stack|browser|console)\.label$/.test(
      part.role,
    );
  if (capturedLabelSlot && flow!.rendered.has(part.componentId)) return "";
  const componentId = escapeXml(part.componentId);
  const connectionId =
    part.role.startsWith("connection.") &&
    !part.role.startsWith("connection.class-marker.")
      ? ` data-graphjson-connection-id="${componentId}"`
      : "";
  const objectId =
    part.objectId === undefined
      ? ""
      : ` data-graphjson-object-id="${escapeXml(part.objectId)}"`;
  const portId =
    part.portId === undefined
      ? ""
      : ` data-graphjson-port-id="${escapeXml(part.portId)}"`;
  const role = ` data-graphjson-role="${escapeXml(part.role)}"`;
  const elementRole = part.portId
    ? ` role="button" aria-label="Port ${escapeXml(part.portId)}"`
    : "";
  const nativeMarker =
    sequenceMarkerMarkup(part, index) ?? classMarkerMarkup(part, index, flow);
  const transform = nativeMarker === undefined ? transformAttribute(part) : "";
  const fallbackFill =
    part.role === "connection.route"
      ? "none"
      : part.role === "port.marker"
        ? DEFAULT_PORT_FILL
        : DEFAULT_FILL;
  const fallbackStroke =
    part.role === "connection.route" ||
    part.portId ||
    part.role === "component.bounds"
      ? DEFAULT_STROKE
      : "none";
  let style = styleAttributes(
    part.style,
    fallbackFill,
    fallbackStroke,
    sampledContourBody(part.role) ||
      sequenceNeoComplexPart(part) ||
      flowCommentRole(part.role) ||
      part.role.startsWith("flowchart.detail-rectangle.") ||
      part.role.startsWith("message.arrow") ||
      sequenceControlMarkerRole(part.role) ||
      part.role.startsWith("connection.class-marker.")
      ? exactCoordinate
      : undefined,
  );
  const override =
    !part.role.startsWith("connection.") &&
    Object.hasOwn(componentTextHosts ?? {}, part.componentId)
      ? componentTextHosts![part.componentId]
      : undefined;
  const effectiveHost = override ? { ...textHost, ...override } : textHost;
  if (override) textHostAttributes(override);
  // Apply only to this component's text; grouped sibling component IDs must
  // resolve their own host, without inheriting an unrelated override.
  let content =
    nativeMarker ??
    geometryMarkup(
      part.geometry,
      part,
      index,
      part.geometry.kind === "group" ? textHost : effectiveHost,
      componentTextHosts,
      flow,
    );
  if (capturedLabelSlot) {
    flow!.rendered.add(part.componentId);
    content = official!;
  }
  if (part.role === "flowchart.comment.native-label") {
    if (official === undefined)
      throw new Error("FLOW_COMMENT_MEASUREMENT_REQUIRED");
    if (flow!.rendered.has(part.componentId))
      throw new Error("FLOW_LABEL_SVG: duplicate target body");
    flow!.rendered.add(part.componentId);
    content = official;
  }
  if (body !== undefined && part.role === "flowchart.tagged-document.body")
    content = body;
  if (detailEffect && part.role === "flowchart.detail-rectangle.body") {
    content = serializeFlowDetailRectangleEffectPaint(
      detailEffect.presentation,
      detailEffect.x,
      detailEffect.y,
      `${flow!.detailEffectScope}-${Array.from(part.componentId, (c) => c.codePointAt(0)!.toString(16)).join("-")}`,
      part.style.opacity ?? 1,
    );
    style = "";
  }
  if (
    official !== undefined &&
    (part.role === "flowchart.detail-rectangle.body" ||
      part.role === "flowchart.polygon.body" ||
      part.role === "flowchart.notched-pentagon.body" ||
      part.role === "flowchart.tagged-document.body")
  ) {
    if (flow!.rendered.has(part.componentId))
      throw new Error("FLOW_LABEL_SVG: duplicate target body");
    flow!.rendered.add(part.componentId);
    const detailTag =
      !detailEffect && part.role === "flowchart.detail-rectangle.body"
        ? flow!.detailTags?.get(part.componentId)
        : undefined;
    if (detailTag) {
      // Preserve official body -> independently filled tag -> label order.
      // Each paint owns its style so opacity is applied once per surface.
      content =
        `<g${style}>${content}</g>` +
        renderPart(detailTag, `${index}-tag`, textHost, componentTextHosts);
      style = "";
    }
    content += official;
  }
  const clip = clipDefinition(part, index);
  const clipMarkup = clip
    ? `<defs><clipPath id="${clip.id}"><path d="${clip.path}"/></clipPath></defs><g clip-path="url(#${clip.id})">${content}</g>`
    : content;
  const clipData = clip
    ? `<path data-graphjson-role="clip" d="${clip.path}" fill="none" stroke="none" pointer-events="none"/>`
    : "";
  return `<g data-graphjson-component-id="${componentId}"${connectionId}${objectId}${portId}${role}${elementRole}${transform}${style}>${clipMarkup}${clipData}</g>`;
}

function renderParts(
  parts: readonly VectorPart[],
  snapshot: SharedLayoutSnapshot,
  options: SvgRenderOptions,
): string {
  let flow: FlowDomRenderContext | undefined;
  const flowVisualPoints: Point[] = [];
  const hasComment = (items: readonly VectorPart[]): boolean =>
    items.some(
      (part) =>
        flowCommentRole(part.role) ||
        (part.geometry.kind === "group" && hasComment(part.geometry.children)),
    );
  if (hasComment(snapshot.parts) && !options.flowLabelDom)
    throw new Error("FLOW_COMMENT_MEASUREMENT_REQUIRED");
  if (options.flowLabelDom) {
    const { graph, snapshot: labels } = options.flowLabelDom;
    assertFlowLabelDomSnapshot(graph, labels);
    // Compare source identities instead of deriving another set of geometry.
    // Parent changes also invalidate a descendant's page-space placement.
    if (
      snapshot.documentId !== graph.id ||
      snapshot.revision !== labels.revision ||
      snapshot.generation !== labels.generation ||
      snapshot.components.length !== graph.components.length ||
      new Set(snapshot.components.map((c) => c.componentId)).size !==
        graph.components.length
    )
      throw new Error("FLOW_LABEL_SVG: stale layout context");
    for (const component of graph.components) {
      const laid = snapshot.components.find(
        (c) => c.componentId === component.id,
      );
      if (
        !laid ||
        laid.layoutKey !== layoutKey(component) ||
        laid.text?.fontSizePt !==
          (component.style.text?.fontSizePt ?? graph.theme.text.fontSizePt)
      )
        throw new Error("FLOW_LABEL_SVG: substituted layout source");
    }
    if (JSON.stringify(options.parts) !== JSON.stringify(snapshot.parts))
      throw new Error("FLOW_LABEL_SVG: parts must match canonical layout");
    const markup = new Map<string, string>(),
      bodies = new Map<string, string>(),
      preciseBodies = new Set<string>(),
      scale = positive(snapshot.unit.scale, "unit.scale");
    for (const [id, entry] of Object.entries(labels.entries)) {
      if (
        options.componentLabels?.[id] !== undefined &&
        options.componentLabels[id] !== entry.request.label
      )
        throw new Error(
          "FLOW_LABEL_SVG: label override conflicts with capture",
        );
      const component = snapshot.components.find((c) => c.componentId === id)!,
        b = component.pageBounds;
      const source = graph.components.find((c) => c.id === id)!;
      const basis = readShapeScale(source.layout),
        width = basis?.baseWidth ?? b.width / scale,
        height = basis?.baseHeight ?? b.height / scale;
      if (entry.bodyPaint) {
        const paint = serializeFlowTaggedDocumentPaint(
          entry.bodyPaint,
          width,
          height,
        );
        bodies.set(
          id,
          `<g transform="translate(${b.x / scale},${b.y / scale}) scale(${b.width / scale / width},${b.height / scale / height})">${paint}</g>`,
        );
      }
      if (
        ["notched-rectangle", "lined-rectangle"].includes(
          String(source.layout.nodeShape ?? source.data.shape),
        )
      )
        preciseBodies.add(id);
      const comment = flowCommentShape(source)
        ? flowCommentRuntimeForComponent(graph, id, entry)
        : undefined;
      const localBounds = {
        x: b.x / scale,
        y: b.y / scale,
        width: b.width / scale,
        height: b.height / scale,
      };
      const matrix = comment
        ? flowCommentLabelMatrix(comment, localBounds)
        : undefined;
      const tr = matrix
        ? undefined
        : flowLabelDomTranslation(
            height,
            entry,
            graph.metadata.mermaidConfig?.value,
            String(source.layout.nodeShape ?? source.data.shape),
            width,
          );
      const box = entry.measurement.bbox;
      const x =
        matrix?.e ??
        b.x / scale +
          scaledLabelAnchor(
            width / 2 + tr!.x,
            box.x + box.width / 2,
            b.width / scale / width,
          );
      const y =
        matrix?.f ??
        b.y / scale +
          scaledLabelAnchor(
            height / 2 + tr!.y,
            box.y + box.height / 2,
            b.height / scale / height,
          );
      // These are view-only extents of the already measured label, not new
      // layout geometry. Apply the same unit scale and component rotation as
      // its unchanged ancestor parts. An explicit page remains a crop contract.
      const measured = entry.measurement.bbox;
      const boxes = [
        b,
        {
          x: (x + measured.x * (matrix?.a ?? 1)) * scale,
          y: (y + measured.y * (matrix?.d ?? 1)) * scale,
          width: measured.width * (matrix?.a ?? 1) * scale,
          height: measured.height * (matrix?.d ?? 1) * scale,
        },
      ];
      if (comment) {
        const paint = flowCommentPaintBounds(comment, localBounds);
        boxes.push({
          x: paint.x * scale,
          y: paint.y * scale,
          width: paint.width * scale,
          height: paint.height * scale,
        });
      }
      const strokeGuard = comment
        ? (source.style.strokeWidth ?? 1.3) * 2 * scale
        : 0;
      const radians = (component.rotationDegrees * Math.PI) / 180,
        cos = Math.cos(radians),
        sin = Math.sin(radians);
      const cx = b.x + b.width / 2,
        cy = b.y + b.height / 2;
      for (const box of boxes)
        for (const px of [box.x - strokeGuard, box.x + box.width + strokeGuard])
          for (const py of [
            box.y - strokeGuard,
            box.y + box.height + strokeGuard,
          ]) {
            flowVisualPoints.push({
              x: cx + cos * (px - cx) - sin * (py - cy),
              y: cy + sin * (px - cx) + cos * (py - cy),
            });
          }
      markup.set(
        id,
        `<g data-flow-official-label="${escapeXml(id)}" transform="${matrix ? flowCommentMatrixAttribute(matrix) : `translate(${x},${y})`}" fill="${DEFAULT_TEXT}" stroke="none" color="${DEFAULT_TEXT}">${serializeFlowLabelDomTree(entry.tree)}</g>`,
      );
    }
    const detailTags = new Map<string, VectorPart>();
    const collect = (part: VectorPart) => {
      if (part.role === "flowchart.detail-rectangle.tag")
        detailTags.set(part.componentId, part);
      if (part.geometry.kind === "group")
        part.geometry.children.forEach(collect);
    };
    parts.forEach(collect);
    flow = { markup, bodies, rendered: new Set(), preciseBodies, detailTags };
  }
  const detailEffects = readFlowDetailRectangleLayoutPaint(snapshot);
  if (detailEffects?.size) {
    if (JSON.stringify(options.parts) !== JSON.stringify(snapshot.parts))
      throw Error("FLOW_DETAIL_EFFECT: parts must match exact bound layout");
    for (const [id, effect] of detailEffects) {
      if (options.componentStyles?.[id] !== undefined)
        throw Error(
          "FLOW_DETAIL_EFFECT: host paint override requires a new bound canonical layout",
        );
      flowVisualPoints.push(...effect.visualPoints);
    }
    flow = {
      ...(flow ?? {
        markup: new Map(),
        bodies: new Map(),
        rendered: new Set(),
        preciseBodies: new Set(),
      }),
      detailEffects,
      detailEffectScope: flowDetailRectangleResourceScope(snapshot),
    };
  }
  flow = vectorRenderContext(parts, flow);
  for (const marker of parts.filter((part) =>
    part.role.startsWith("connection.class-marker."),
  )) {
    // SVG's default miter limit is four half-widths; acute official contours
    // can extend farther than the centerline plus a single half-width.
    const extent = vectorPartsExtent([marker]),
      guard = (marker.style.strokeWidth ?? 1) * 2;
    flowVisualPoints.push(
      { x: extent.left - guard, y: extent.top - guard },
      { x: extent.right + guard, y: extent.bottom + guard },
    );
  }
  const page = options.page;
  // Shared connection labels have page-space text rectangles. Include their
  // positive extent without deriving a second label position or moving parts.
  // Transformed/negative extents retain the existing explicit-page contract.
  const labelBoxes = parts.flatMap((part) =>
    part.role === "connection.label" &&
    part.geometry.kind === "text" &&
    !part.transform
      ? [part.geometry]
      : [],
  );
  // Round the viewport outwards, with a one-unit paint guard. Chromium rounds
  // fractional intrinsic SVG sizes to layout pixels; exact-edge boxes can clip
  // despite mathematically contained coordinates. Label/part precision stays
  // unchanged, and explicit page/physical viewport values remain authoritative.
  const originX = page
    ? finiteNumber(page.x, 0)
    : Math.min(0, ...flowVisualPoints.map((point) => Math.floor(point.x) - 1));
  const originY = page
    ? finiteNumber(page.y, 0)
    : Math.min(0, ...flowVisualPoints.map((point) => Math.floor(point.y) - 1));
  const width = positive(
    page?.width ??
      Math.max(
        1,
        ...snapshot.components.map(
          (component) => component.pageBounds.x + component.pageBounds.width,
        ),
        ...snapshot.connections.flatMap((connection) =>
          connection.points.map((point) => point.x),
        ),
        ...labelBoxes.map((box) => box.x + box.width),
        ...flowVisualPoints.map((point) => Math.ceil(point.x) + 1),
      ) - originX,
    "page.width",
  );
  const height = positive(
    page?.height ??
      Math.max(
        1,
        ...snapshot.components.map(
          (component) => component.pageBounds.y + component.pageBounds.height,
        ),
        ...snapshot.connections.flatMap((connection) =>
          connection.points.map((point) => point.y),
        ),
        ...labelBoxes.map((box) => box.y + box.height),
        ...flowVisualPoints.map((point) => Math.ceil(point.y) + 1),
      ) - originY,
    "page.height",
  );
  const title = options.title ?? snapshot.documentId;
  const description = options.description ?? title;
  const background = validColor(page?.background, "#ffffff");
  const viewportWidth = options.viewport
    ? positive(options.viewport.width, "viewport.width")
    : width;
  const viewportHeight = options.viewport
    ? positive(options.viewport.height, "viewport.height")
    : height;
  const scope = clipNamespace(parts);
  const renderedParts = parts
    .map((part, index) =>
      renderPart(
        part,
        `${scope}-${index}`,
        options.textHost,
        options.componentTextHosts,
        flow,
      ),
    )
    .join("");
  if (flow && flow.rendered.size !== flow.markup.size)
    throw new Error("FLOW_LABEL_SVG: missing target body");
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="graphjson-title graphjson-description" width="${number(viewportWidth)}" height="${number(viewportHeight)}" viewBox="${number(originX)} ${number(originY)} ${number(width)} ${number(height)}" data-graphjson-document-id="${escapeXml(snapshot.documentId)}" data-graphjson-revision="${snapshot.revision}" data-graphjson-content-hash="${escapeXml(snapshot.contentHash)}"${textHostAttributes(options.textHost)}>`,
    '<title id="graphjson-title">' + escapeXml(title) + "</title>",
    '<desc id="graphjson-description">' + escapeXml(description) + "</desc>",
    `<rect data-graphjson-role="page.background" x="${number(originX)}" y="${number(originY)}" width="${number(width)}" height="${number(height)}" fill="${escapeXml(background)}"/>`,
    `<g data-graphjson-role="page.content">${renderedParts}</g>`,
    "</svg>",
  ].join("");
}

function serializeMarkup(markup: string, mode: SvgRenderMode): string {
  if (mode === "node") return markup;
  const Parser = (
    globalThis as typeof globalThis & { DOMParser?: typeof DOMParser }
  ).DOMParser;
  const Serializer = (
    globalThis as typeof globalThis & { XMLSerializer?: typeof XMLSerializer }
  ).XMLSerializer;
  if (typeof Parser !== "function" || typeof Serializer !== "function") {
    throw new Error(
      "INVALID_SVG_OPTION: browser mode requires DOMParser and XMLSerializer",
    );
  }
  const parsed = new Parser().parseFromString(markup, "image/svg+xml");
  if (parsed.querySelector("parsererror"))
    throw new Error("INVALID_SVG_GEOMETRY: generated SVG is not well-formed");
  return new Serializer().serializeToString(parsed.documentElement);
}

export function renderSharedLayoutToSvg(
  snapshot: SharedLayoutSnapshot,
  options: SvgRenderOptions,
): SvgRenderResult {
  assertSnapshot(snapshot);
  if (!options || (options.mode !== "browser" && options.mode !== "node")) {
    throw new Error("INVALID_SVG_OPTION: mode must be browser or node");
  }
  if (!Array.isArray(options.parts)) {
    throw new Error(
      "INVALID_SVG_OPTION: parts must be an explicit VectorPart array",
    );
  }
  const canonical = normalizeVectorParts(options.parts);
  assertSequenceNeoComplexPaintParts(canonical);
  const expected = sharedLayoutVectorParts(snapshot, options);
  assertSequenceNeoComplexPaintParts(expected);
  if (
    (canonical.some(sequenceNeoComplexPart) ||
      expected.some(sequenceNeoComplexPart)) &&
    JSON.stringify(canonical) !== JSON.stringify(expected)
  ) {
    throw Error(
      "SEQUENCE_NEO_COMPLEX_PAINT: parts must match the frozen source scene before host paint",
    );
  }
  const parts = applyHostStyles(canonical, options);
  const hasNative = (items: readonly VectorPart[]): boolean =>
    items.some(
      (part) =>
        part.role.startsWith("mermaid.native.") ||
        (part.geometry.kind === "group" && hasNative(part.geometry.children)),
    );
  // Legacy critical-role comparison intentionally covers selected editor
  // bounds/routes only. A native scene needs complete part/style/clip coverage.
  if (
    (hasNative(expected) || hasNative(parts)) &&
    JSON.stringify(parts) !== JSON.stringify(expected)
  ) {
    throw new Error(
      "SVG_NATIVE_SCENE_PARTS_MISMATCH: native parts must match the frozen scene exactly",
    );
  }
  const tolerance = options.tolerance ?? 0.01;
  // Left is the canonical snapshot parts; right is what will actually be
  // serialized. This surfaces stale, missing or tampered parts without
  // silently repairing them.
  const geometryDiff = compareCriticalGeometry(expected, parts, tolerance);
  const geometricMarkup = renderParts(parts, snapshot, options);
  if (options.mode === "node")
    return Object.freeze({
      markup: geometricMarkup,
      geometryHash: geometryHash(parts, snapshot),
      parts,
      documentId: snapshot.documentId,
      revision: snapshot.revision,
      contentHash: snapshot.contentHash,
      mode: options.mode,
      geometryDiff,
    });
  const markup = serializeMarkup(geometricMarkup, options.mode);
  return Object.freeze({
    markup,
    geometryHash: geometryHash(parts, snapshot),
    parts,
    documentId: snapshot.documentId,
    revision: snapshot.revision,
    contentHash: snapshot.contentHash,
    mode: options.mode,
    geometryDiff,
  });
}

/**
 * Browser adapter: renders the same frozen parts through a real DOM parser and
 * serializer. Geometry, units and text conversion are identical to Node; only
 * the serialization boundary differs.
 */
export async function renderBrowserSharedLayoutToSvg(
  snapshot: SharedLayoutSnapshot,
  options: Omit<SvgRenderOptions, "mode"> & { readonly mode?: "browser" },
): Promise<SvgRenderResult> {
  const Parser = (
    globalThis as typeof globalThis & { DOMParser?: typeof DOMParser }
  ).DOMParser;
  const Serializer = (
    globalThis as typeof globalThis & { XMLSerializer?: typeof XMLSerializer }
  ).XMLSerializer;
  if (typeof Parser !== "function" || typeof Serializer !== "function") {
    throw new Error(
      "INVALID_SVG_OPTION: browser mode requires DOMParser and XMLSerializer",
    );
  }
  const rendered = renderSharedLayoutToSvg(snapshot, {
    ...options,
    mode: "browser",
  });
  const parsed = new Parser().parseFromString(rendered.markup, "image/svg+xml");
  if (parsed.querySelector("parsererror"))
    throw new Error("INVALID_SVG_GEOMETRY: generated SVG is not well-formed");
  return Object.freeze({
    ...rendered,
    markup: new Serializer().serializeToString(parsed.documentElement),
  });
}

export function renderSvgParts(
  parts: readonly VectorPart[],
  textHost?: SvgTextHostOptions,
): string {
  const attributes = textHostAttributes(textHost);
  const canonical = normalizeVectorParts(parts),
    scope = clipNamespace(canonical);
  assertSequenceNeoComplexPaintParts(canonical);
  const context = vectorRenderContext(canonical);
  const markup = canonical
    .map((part, index) =>
      renderPart(part, `${scope}-${index}`, textHost, undefined, context),
    )
    .join("");
  return textHost ? `<g${attributes}>${markup}</g>` : markup;
}
