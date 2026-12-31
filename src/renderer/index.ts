import { pathData } from "../core/render/svg-renderer.js";
import { buildMindmapShapeGeometry } from "../core/model/v1/mindmap-shape-geometry.js";
import { resolveMindmapShape } from "../core/domain/mindmap-shapes.js";
import { palette } from "./theme.js";
import { vectorSvg, type VectorScene } from "./vector.js";
export { sceneRevision, type VectorScene, type Layer } from "./vector.js";
import { GraphValidator, fail } from "../validator/index.js";
import type { Bounds, Point, Node, Edge } from "../spec/index.js";
export type Geometry = {
  scene?: VectorScene;
  paths?: Record<
    string,
    {
      points: Point[];
      label?: Point;
      curve?: "cubic";
      stroke?: string;
      strokeWidth?: number;
    }
  >;
  slots?: Record<string, number>;
  wrap?: Record<string, number[]>;
  boxes?: Record<string, Required<Bounds>>;
};
export type Viewport = { zoom?: number; x?: number; y?: number };
type Paint = {
  d: string;
  fill: string;
  stroke: string;
  width: number;
  dash: number[];
  fillAlpha: number;
  strokeAlpha: number;
};
type Text = { text: string; x: number; y: number; size: number; color: string };
const ink = "#182945",
  accent = "#405bd8";
const xml = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
function color(s: string | undefined, fallback: string) {
  if (s === undefined) return fallback;
  if (
    !/^(?:#(?:[\da-f]{3}|[\da-f]{6})|black|white|red|green|blue|transparent|none)$/i.test(
      s,
    )
  )
    fail("UNSUPPORTED_COLOR", "/style", s);
  return s === "none" ? "transparent" : s;
}
function finite(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}
function point(p: Point | undefined): p is Point {
  return !!p && finite(p.x) && finite(p.y);
}
export type PaintFrame = ReturnType<typeof scene>;
function scene(input: unknown, geometry: Geometry = {}) {
  const g = GraphValidator.read(input),
    family = g.metadata.diagramType;
  if (!["flowchart", "er", "mindmap"].includes(family))
    fail("UNSUPPORTED_GRAPH", "/metadata/diagramType", family);
  const { width, height } = g.page;
  const { theme, opacity } = palette(g);
  const themed = !!g.metadata.diagramTheme;
  function slotFor(id: string) {
    const i = geometry.slots?.[id] ?? 0;
    if (!Number.isInteger(i) || i < 0 || i >= theme.colors.length)
      fail("INVALID_SLOT", "/slots", id);
    return theme.colors[i];
  }
  const background = color(g.page.background, "#ffffff");
  const groups: Paint[] = [],
    edges: Paint[] = [],
    nodes: Paint[] = [],
    texts: Text[] = [];
  const size = (pt?: number) => ((pt ?? g.theme.text.fontSizePt) * 4) / 3;
  function box(
    id: string,
    b: Bounds | undefined,
    n: Node,
    label: unknown,
    p: string,
    group = false,
    object?: Record<string, unknown>,
  ) {
    if (
      !b ||
      !finite(b.x) ||
      !finite(b.y) ||
      !finite(b.width) ||
      !finite(b.height) ||
      b.width <= 0 ||
      b.height <= 0
    )
      fail("MISSING_LAYOUT", p, "Provide x, y, width and height for " + id);
    const { x, y, width: w, height: h } = b,
      cx = x + w / 2,
      cy = y + h / 2,
      s = { ...n.style };
    if (object) {
      const slot = slotFor(id),
        root = object.type === "root";
      s.fill ??= root ? slot.color : slot.fill;
      s.stroke ??= slot.stroke;
      s.textColor ??= root ? "#ffffff" : slot.text;
      s.fillOpacity ??= opacity;

      const style = n.style.objects?.[id] ?? {};
      if (style.text)
        s.text = {
          ...s.text,
          ...(style.text as NonNullable<Node["style"]["text"]>),
        };
      if (Array.isArray(style.strokeDasharray))
        s.strokeDasharray = style.strokeDasharray;
      for (const key of ["fill", "stroke", "textColor"] as const) {
        const value = style[key];
        if (value !== undefined) {
          if (typeof value !== "string") fail("UNSUPPORTED_COLOR", p, key);
          s[key] = value;
        }
      }
      for (const key of [
        "strokeWidth",
        "fillOpacity",
        "strokeOpacity",
      ] as const) {
        const value = style[key];
        if (value !== undefined) {
          if (!finite(value) || value < 0) fail("INVALID_STYLE", p, key);
          s[key] = value;
        }
      }
    }
    if (n.rotation || n.assetRef || (s.objects && !object))
      fail(
        "UNSUPPORTED_COMPONENT",
        p,
        "Rotation, assets and object styles are outside this profile",
      );
    const shape = group && n.layout.nodeShape === "custom"
      ? "rounded-rect"
      : object
      ? resolveMindmapShape(object.shape ?? "rect")
      : (n.layout.nodeShape ?? "rect");
    let d: string;
    switch (shape) {
      case "cylinder": {
        const radius = Math.min(h / 6, w / 8);
        const top = y + radius, bottom = y + h - radius;
        const arc = `A${w / 2} ${radius} 0 0`;
        d = `M${x} ${top} ${arc} 1 ${x+w} ${top} V${bottom} ${arc} 1 ${x} ${bottom} Z M${x} ${top} ${arc} 0 ${x+w} ${top}`;
        break;
      }
      case "cloud":
      case "bang":
      case "hexagon": {
        const { body } = buildMindmapShapeGeometry(shape, {
          x,
          y,
          width: w,
          height: h,
        });
        if (body.kind === "path") d = pathData(body);
        else if (body.kind === "polygon")
          d = "M" + body.points.map((pt) => pt.x + " " + pt.y).join("L") + "Z";
        else fail("UNSUPPORTED_SHAPE", p, String(shape));
        break;
      }
      case "default":
      case "rounded-rect": {
        const radius = Math.min(8, w / 2, h / 2);
        d = `M${x + radius} ${y} H${x + w - radius} Q${x + w} ${y} ${x + w} ${y + radius} V${y + h - radius} Q${x + w} ${y + h} ${x + w - radius} ${y + h} H${x + radius} Q${x} ${y + h} ${x} ${y + h - radius} V${y + radius} Q${x} ${y} ${x + radius} ${y}Z`;
        break;
      }
      case "rect":
        d = "M" + x + " " + y + "h" + w + "v" + h + "h-" + w + "Z";
        break;
      case "diamond":
        d =
          "M" +
          cx +
          " " +
          y +
          "L" +
          (x + w) +
          " " +
          cy +
          " " +
          cx +
          " " +
          (y + h) +
          " " +
          x +
          " " +
          cy +
          "Z";
        break;
      case "circle":
      case "ellipse":
        d =
          "M" +
          x +
          " " +
          cy +
          "a" +
          w / 2 +
          " " +
          h / 2 +
          " 0 1 0 " +
          w +
          " 0a" +
          w / 2 +
          " " +
          h / 2 +
          " 0 1 0 -" +
          w +
          " 0Z";
        break;
      default:
        fail("UNSUPPORTED_SHAPE", p, String(shape));
    }
    (group ? groups : nodes).push({
      d,
      fill: color(
        s.fill,
        themed ? theme.primary.fill : group ? "#f6f7fb" : "#edf0ff",
      ),
      stroke: color(s.stroke, themed ? theme.primary.stroke : accent),
      width: s.strokeWidth ?? 1.6,
      dash: s.strokeDasharray ?? [],
      fillAlpha: s.fillOpacity ?? opacity,
      strokeAlpha: s.strokeOpacity ?? 1,
    });
    if (label !== undefined && typeof label !== "string")
      fail("UNSUPPORTED_LABEL", p, "Expected text");
    if (label) {
      const font = size(s.text?.fontSizePt),
        textColor = color(s.textColor, themed ? theme.neutral.text : ink);
      const offsets = geometry.wrap?.[id] ?? [];
      if (
        !Array.isArray(offsets) ||
        offsets.some(
          (v, i) =>
            !Number.isInteger(v) ||
            v <= (offsets[i - 1] ?? 0) ||
            v >= label.length,
        )
      )
        fail("INVALID_WRAP", p, id);
      const lines = [...offsets, label.length].flatMap((end, i) =>
        label
          .slice(offsets[i - 1] ?? 0, end)
          .trim()
          .split(/<br\s*\/?>|\n/gi),
      );
      const book = object?.icon === "fa fa-book";
      if (object?.icon && !book) fail("UNSUPPORTED_ICON", p, id);
      const center = group ? y + 16 : cy + (book ? font * 0.45 : 0);
      if (book) {
        const left = cx - 6,
          top = y + 4;
        nodes.push({
          d: `M${left} ${top}h12v12h-12ZM${left} ${top + 3}h12M${left} ${top + 6}h12M${left} ${top + 9}h12`,
          stroke: textColor,
          fill: "transparent",
          width: 0.65,
          dash: [],
          strokeAlpha: 1,
          fillAlpha: 0,
        });
      }
      lines.forEach((text, i) =>
        texts.push({
          text,
          x: cx,
          y: center + (i - (lines.length - 1) / 2) * font * 1.25,
          size: font,
          color: textColor,
        }),
      );
    }
  }
  function line(id: string, p: string, s: Edge["style"], label: unknown) {
    const route = geometry.paths?.[id],
      pts = route?.points;
    if (!route || !Array.isArray(pts) || pts.length < 2 || !pts.every(point))
      fail("MISSING_EDGE_PATH", p, "Provide a complete path for " + id);
    if (
      route.curve !== undefined &&
      (route.curve !== "cubic" || pts.length !== 4)
    )
      fail("INVALID_CURVE", p, id);
    if (
      route.strokeWidth !== undefined &&
      (!finite(route.strokeWidth) || route.strokeWidth < 0)
    )
      fail("INVALID_STYLE", p, id);
    const stroke = color(
      route.stroke ?? s.stroke,
      family === "mindmap"
        ? slotFor(id).stroke
        : themed
          ? theme.neutral.line
          : accent,
    );
    const paint = {
      stroke,
      width: route.strokeWidth ?? s.strokeWidth ?? 2,
      fill: "transparent",
      fillAlpha: 1,
      strokeAlpha: 1,
    };
    edges.push({
      ...paint,
      d:
        route.curve === "cubic"
          ? `M${pts[0].x} ${pts[0].y}C${pts
              .slice(1)
              .map((v) => v.x + " " + v.y)
              .join(" ")}`
          : "M" + pts.map((v) => v.x + " " + v.y).join("L"),
      dash:
        s.lineType === "dotted"
          ? [2, 4]
          : s.lineType === "dashed"
            ? [7, 5]
            : [],
    });
    function arrow(marker: string | undefined, a: Point, b: Point) {
      if (!marker || marker === "none") return;
      if (marker !== "arrow" && marker !== "classic") fail("UNSUPPORTED_MARKER", p, marker);
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (!length) fail("MISSING_DIRECTION", p, id);
      const dx = (b.x - a.x) / length,
        dy = (b.y - a.y) / length;
      edges.push({
        ...paint,
        dash: [],
        fill: stroke,
        width: 0,
        d:
          "M" +
          b.x +
          " " +
          b.y +
          "l" +
          (-10 * dx + 5 * dy) +
          " " +
          (-10 * dy - 5 * dx) +
          "l" +
          -10 * dy +
          " " +
          10 * dx +
          "Z",
      });
    }
    arrow(s.startMarker, pts[1], pts[0]);
    arrow(s.endMarker, pts[pts.length - 2], pts[pts.length - 1]);
    if (label !== undefined && typeof label !== "string")
      fail("UNSUPPORTED_LABEL", p, id);
    if (label) {
      if (!point(route?.label)) fail("MISSING_LABEL_POSITION", p, id);
      texts.push({
        text: label,
        x: route.label.x,
        y: route.label.y,
        size: size(s.text?.fontSizePt),
        color: ink,
      });
    }
  }
  g.components.forEach((n, i) => {
    const p = "/components/" + i;
    if (family === "mindmap") {
      const objects = n.data.objects as Array<Record<string, unknown>>;
      if (!Array.isArray(objects) || !objects.length)
        fail("UNSUPPORTED_GRAPH", p, "Missing mindmap objects");
      for (const o of objects) {
        const id = String(o.id);
        if (o.type !== "root") {
          if (!objects.some((parent) => parent.id === o.parentId))
            fail("UNKNOWN_PARENT", p, id);
          line(id, p + "/data/objects", {}, undefined);
        }
        box(
          id,
          geometry.boxes?.[id],
          n,
          o.label,
          p + "/data/objects",
          false,
          o,
        );
      }
    } else {
      if (n.data.objects) fail("UNSUPPORTED_COMPONENT", p, "Use simple labels");
      const b =
        geometry.boxes?.[n.id] ??
        (n.placement.mode === "free" && n.placement.parentId === null
          ? n.bounds
          : undefined);
      box(
        n.id,
        b,
        n,
        n.data.label,
        p + "/bounds",
        n.kind === "flowchart.subgraph",
      );
    }
  });
  g.connections.forEach((e, i) =>
    line(e.id, "/connections/" + i + "/route", e.style, e.data.label),
  );
  return {
    width,
    height,
    background,
    paths: [...groups, ...edges, ...nodes],
    texts,
  };
}
function view(v: Viewport) {
  const { zoom = 1, x = 0, y = 0 } = v;
  if (!finite(zoom) || zoom <= 0 || !finite(x) || !finite(y))
    fail("INVALID_VIEW", "/", "Invalid transform");
  return { zoom, x, y };
}
export class GraphRenderer {
  static async leafer(
    canvas: HTMLCanvasElement,
    input: unknown,
    geometry?: Geometry,
    viewport: Viewport = {},
  ) {
    geometry ??= GraphValidator.read(input).geometry;
    // Embedded vector scenes require SVG clip paths, gradients and text spans.
    if (geometry?.scene) {
      await this.canvas(canvas, input, geometry, viewport);
      canvas.dataset.renderer = "vector";
      return;
    }
    const frame = scene(input, geometry);
    const transform = view(viewport);
    if (frame.width > 16384 || frame.height > 16384 || frame.width * frame.height > 32000000)
      fail("PAGE_TOO_LARGE", "/page", "Canvas limit exceeded");
    const { paintLeafer } = await import("./leafer.js");
    await paintLeafer(canvas, frame, transform);
    canvas.dataset.renderer = "leafer";
  }
  static svg(input: unknown, geometry?: Geometry, viewport: Viewport = {}) {
    geometry ??= GraphValidator.read(input).geometry;
    if (geometry?.scene)
      return vectorSvg(
        GraphValidator.read(input),
        geometry.scene,
        view(viewport),
      );
    const { width, height, background, paths, texts } = scene(input, geometry),
      { zoom, x, y } = view(viewport);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${background}"/><g transform="translate(${x} ${y}) scale(${zoom})">${paths.map((p) => `<path d="${p.d}" fill="${p.fill}" fill-opacity="${p.fillAlpha}" stroke="${p.stroke}" stroke-width="${p.width}" stroke-opacity="${p.strokeAlpha}" stroke-dasharray="${p.dash.join(" ") || "none"}"/>`).join("")}${texts.map((t) => `<text x="${t.x}" y="${t.y}" fill="${t.color}" font-family="system-ui,sans-serif" font-size="${t.size}" text-anchor="middle" dominant-baseline="central">${xml(t.text)}</text>`).join("")}</g></svg>`;
  }
  static async canvas(
    canvas: HTMLCanvasElement,
    input: unknown,
    geometry?: Geometry,
    viewport: Viewport = {},
  ) {
    geometry ??= GraphValidator.read(input).geometry;
    canvas.dataset.renderer = "canvas";
    if (geometry?.scene) {
      const svg = this.svg(input, geometry, viewport);
      const [, , w, h] = geometry.scene.viewBox;
      const width = Math.ceil(w),
        height = Math.ceil(h);
      if (width > 16384 || height > 16384 || width * height > 32000000)
        fail("PAGE_TOO_LARGE", "/scene", "Canvas limit exceeded");
      const image = new Image();
      const url = URL.createObjectURL(
        new Blob([svg], { type: "image/svg+xml" }),
      );
      try {
        image.src = url;
        await image.decode();
        canvas.width = width;
        canvas.height = height;
        const ctx =
          canvas.getContext("2d") ??
          fail("CANVAS_UNAVAILABLE", "/", "Canvas 2D required");
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(image, 0, 0, width, height);
        return;
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    const { width, height, background, paths, texts } = scene(input, geometry),
      { zoom, x, y } = view(viewport);
    if (width > 16384 || height > 16384 || width * height > 32000000)
      fail("PAGE_TOO_LARGE", "/page", "Canvas limit exceeded");
    canvas.width = Math.ceil(width);
    canvas.height = Math.ceil(height);
    const c =
      canvas.getContext("2d") ??
      fail("CANVAS_UNAVAILABLE", "/", "Canvas 2D required");
    c.fillStyle = background;
    c.fillRect(0, 0, width, height);
    c.save();
    c.translate(x, y);
    c.scale(zoom, zoom);
    for (const p of paths) {
      const path = new Path2D(p.d);
      c.fillStyle = p.fill;
      c.globalAlpha = p.fillAlpha;
      c.fill(path);
      if (p.width) {
        c.strokeStyle = p.stroke;
        c.lineWidth = p.width;
        c.setLineDash(p.dash);
        c.globalAlpha = p.strokeAlpha;
        c.stroke(path);
      }
    }
    c.globalAlpha = 1;
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (const t of texts) {
      c.fillStyle = t.color;
      c.font = t.size + "px system-ui,sans-serif";
      c.fillText(t.text, t.x, t.y);
    }
    c.restore();
  }
}
