import { type ConnectionLabelAnchor } from "./connection-label-layout.js";
import {
  type VectorPart,
  type VectorTransform,
  type VectorMatrix,
  IDENTITY_VECTOR_MATRIX,
  transformVectorPoint,
  composeVectorMatrices,
  vectorTransformMatrix,
} from "./vector-geometry.js";
import { type ComponentV1 } from "../../domain/graph-json-v1/types.js";
import { hashText } from "../../shared/hash.js";
import { includeArcSweep } from "./svg-arc-extrema.js";

export interface LayoutUnitConfig {
  /** Runtime geometry unit. `px` uses the fixed 96/72 text conversion. */
  readonly unit: "px";
  readonly scale: number;
}

export interface LayoutBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface LaidOutPort {
  readonly portId: string;
  readonly side: "top" | "right" | "bottom" | "left";
  readonly offset: number;
  readonly x: number;
  readonly y: number;
}

export interface LaidOutComponent {
  readonly componentId: string;
  readonly kind: string;
  readonly version: number;
  readonly libraryRef: string;
  readonly revision: number;
  readonly layoutKey: string;
  readonly layoutId: string;
  readonly depth: number;
  readonly parentComponentId: string | null;
  readonly order: number;
  readonly localBounds: LayoutBounds;
  readonly pageBounds: LayoutBounds;
  readonly rotationDegrees: number;
  readonly text:
    { readonly content: string; readonly fontSizePt: number } | undefined;
  readonly ports: readonly LaidOutPort[];
  readonly objects: readonly string[];
  readonly invalidationDependencies: readonly string[];
}

export interface LaidOutConnectionEndpoint {
  readonly componentId: string;
  readonly portId: string;
  readonly x: number;
  readonly y: number;
}

export interface LaidOutConnection {
  readonly connectionId: string;
  readonly revision: number;
  readonly source: LaidOutConnectionEndpoint;
  readonly target: LaidOutConnectionEndpoint;
  readonly points: readonly { readonly x: number; readonly y: number }[];
  readonly labelAnchor?: ConnectionLabelAnchor;
}

export interface LayoutDependencyEntry {
  readonly components: readonly string[];
  readonly connections: readonly string[];
}

export interface SharedLayoutSnapshot {
  readonly documentId: string;
  readonly revision: number;
  readonly generation: number;
  readonly unit: LayoutUnitConfig;
  readonly contentHash: string;
  readonly components: readonly LaidOutComponent[];
  readonly connections: readonly LaidOutConnection[];
  /** Canonical T37 draw order consumed by every renderer/export host. */
  readonly parts: readonly VectorPart[];
  readonly architectureEditorParts?: readonly VectorPart[];
  readonly blockEditorParts?: readonly VectorPart[];
  readonly dependencies: Readonly<Record<string, LayoutDependencyEntry>>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function invalid(code: string, message: string): never {
  throw new Error(`${code}: ${message}`);
}

function stableJson(value: unknown): string {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    typeof value === "number"
  )
    return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (!isRecord(value))
    invalid("INVALID_LAYOUT_OPTION", "layout input must be JSON data");
  return `{${Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`)
    .join(",")}}`;
}

export function layoutKey(component: ComponentV1): string {
  const stable = {
    componentId: component.id,
    kind: component.kind,
    version: component.version,
    libraryRef: component.libraryRef,
    placement: component.placement,
    bounds: component.bounds,
    rotation: component.rotation ?? 0,
    data: component.data,
    layout: component.layout,
    style: component.style,
    ports: component.ports,
  };
  return hashText(stableJson(stable));
}

/**
 * 图元的二维包围盒。`left`/`top` 可为负（内容可以落在画布原点之外）。
 */
export interface VectorPartsExtent {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

/**
 * SVG 圆弧命令 `A rx ry rotation largeArc sweep x y` 的凸出部分会超出起点和终点。
 * 只取端点会让包围盒漏掉弧顶/弧底（饼图的圆底正好落在弧中段），
 * 表现为预览与导出被切掉一截。
 *
 * 算法（SVG 规范 F.6.5 端点圆心化 + F.6.4 角度扫描）：
 * 1. 由两端点与半径解出圆心（largeArc/sweep 决定两解中取哪个）；
 * 2. 算出起点角、终点角与扫过角度；
 * 3. 枚举 0/90/180/270 度四个象限方向角，落在弧段内的把 cx±rx、cy±ry 纳入包围盒。
 */

/**
 * 共享布局图元的权威包围盒。
 *
 * 预览 SVG 的 viewBox、导出页面尺寸、画布滚动区都应由这一份实现决定：
 * 三处各写一遍必然漂移，实测就出现过「VSDX 正常但预览缺角」——
 * 预览版把 path 命令的 x/y 与当前 minX/minY 交叉配对，首个图元是 path 时
 * 会把 minY 伪造成 0，包围盒因此偏移，菱形之类多顶点的图形首当其冲。
 */
export function vectorPartsExtent(
  parts: readonly {
    readonly geometry: unknown;
    readonly transform?: VectorTransform;
  }[],
): VectorPartsExtent {
  let matrix: VectorMatrix = IDENTITY_VECTOR_MATRIX;
  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  const include = (x: unknown, y: unknown): void => {
    if (typeof x !== "number" || typeof y !== "number") return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const point = transformVectorPoint(matrix, { x, y });
    left = Math.min(left, point.x);
    top = Math.min(top, point.y);
    right = Math.max(right, point.x);
    bottom = Math.max(bottom, point.y);
  };
  const visit = (geometry: unknown): void => {
    if (!geometry || typeof geometry !== "object") return;
    const value = geometry as Record<string, unknown>;
    const number = (key: string): number | undefined => {
      const candidate = value[key];
      return typeof candidate === "number" && Number.isFinite(candidate)
        ? candidate
        : undefined;
    };
    const kind = value.kind;
    if (kind === "group") {
      const children = value.children;
      if (Array.isArray(children)) {
        const parent = matrix;
        const group = composeVectorMatrices(
          parent,
          vectorTransformMatrix(value.transform as VectorTransform | undefined),
        );
        for (const child of children) {
          const part = child as {
            geometry: unknown;
            transform?: VectorTransform;
          };
          matrix = composeVectorMatrices(
            group,
            vectorTransformMatrix(part.transform),
          );
          visit(part.geometry);
        }
        matrix = parent;
      }
      return;
    }
    if (kind === "text" && value.inkBounds) {
      visit({ kind: "rect", ...(value.inkBounds as object) });
      return;
    }
    if (kind === "rect" || kind === "text" || kind === "image") {
      const x = number("x") ?? 0;
      const y = number("y") ?? 0;
      const width = number("width") ?? 0,
        height = number("height") ?? 0;
      include(x, y);
      include(x + width, y);
      include(x, y + height);
      include(x + width, y + height);
    } else if (kind === "ellipse" || kind === "arc") {
      const cx = number("cx") ?? 0;
      const cy = number("cy") ?? 0;
      const rx = number("rx") ?? 0;
      const ry = number("ry") ?? 0;
      const center = transformVectorPoint(matrix, { x: cx, y: cy });
      const dx = Math.hypot(matrix.a * rx, matrix.c * ry);
      const dy = Math.hypot(matrix.b * rx, matrix.d * ry);
      const parent = matrix;
      matrix = IDENTITY_VECTOR_MATRIX;
      include(center.x - dx, center.y - dy);
      include(center.x + dx, center.y + dy);
      matrix = parent;
    } else if (kind === "polyline" || kind === "polygon") {
      const points = value.points;
      if (Array.isArray(points)) {
        for (const point of points) {
          const item = point as Record<string, unknown>;
          include(item.x, item.y);
        }
      }
    } else if (kind === "cubic-bezier") {
      for (const key of ["start", "control1", "control2", "end"] as const) {
        const point = value[key] as Record<string, unknown> | undefined;
        include(point?.x, point?.y);
      }
    } else if (kind === "path") {
      // 每个命令的 x/y 必须成对取用；分别配对当前 minX/minY 会伪造坐标。
      const commands = value.commands;
      if (Array.isArray(commands)) {
        let cursor: { readonly x: number; readonly y: number } | null = null;
        for (const command of commands) {
          const item = command as Record<string, unknown>;
          include(item.x, item.y);
          include(item.x1, item.y1);
          include(item.x2, item.y2);
          if (item.kind === "arc") includeArcSweep(cursor, item, include);
          if (typeof item.x === "number" && typeof item.y === "number") {
            cursor = { x: item.x, y: item.y };
          }
        }
      }
    }
  };
  for (const part of parts) {
    matrix = vectorTransformMatrix(part.transform);
    visit(part.geometry);
  }
  if (!Number.isFinite(left) || !Number.isFinite(top)) {
    return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  }
  return {
    left,
    top,
    right,
    bottom,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}
