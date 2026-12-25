import { palette, paintToken } from "./theme.js";
import { fail } from "../validator/index.js";
import type { Graph } from "../spec/index.js";

const primitives = [
  "g",
  "rect",
  "circle",
  "line",
  "path",
  "ellipse",
  "polyline",
  "polygon",
  "text",
  "tspan",
  "defs",
  "clipPath",
  "marker",
  "linearGradient",
  "stop",
] as const;
export type Layer = {
  type: (typeof primitives)[number];
  attrs: Record<string, string>;
  children?: Layer[];
  text?: string;
  field?: string[];
};
export type VectorScene = {
  revision: string;
  viewBox: [number, number, number, number];
  attrs: Record<string, string>;
  children: Layer[];
};
function invalid(reason: string): never {
  fail("INVALID_SCENE", "/scene", reason);
}
function escape(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
const keys = new Set(
  "cx cy d dx dy stop-opacity dominant-baseline fill-rule font-family font-size font-style font-weight gradientUnits height id markerHeight markerUnits markerWidth offset opacity orient overflow paint-order points preserveAspectRatio r refX refY rx ry stroke-dasharray stroke-linecap stroke-linejoin stroke-opacity stroke-width text-anchor transform viewBox width x x1 x2 y y1 y2 fill-opacity stroke-miterlimit white-space color".split(
    " ",
  ),
);
const paint = new Set([
  "stroke",
  "fill",
  "stop-color",
  "marker-start",
  "marker-end",
  "clip-path",
]);
// A stable change detector for paired files, independent of JSON key order.
export function sceneRevision(graph: Graph) {
  const { diagramTheme, ...metadata } = graph.metadata;
  const { geometry: _, ...semantic } = graph;
  const json = JSON.stringify({ ...semantic, metadata }, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
  let hash = 0;
  for (let i = 0; i < json.length; i++)
    hash = (Math.imul(hash, 31) + json.charCodeAt(i)) >>> 0;
  return graph.id + "-" + hash.toString(36);
}
export function vectorSvg(
  graph: Graph,
  scene: VectorScene,
  v: { zoom: number; x: number; y: number },
) {
  if (scene.revision !== sceneRevision(graph))
    fail(
      "STALE_SCENE",
      "/scene/revision",
      "Supply geometry for this graph revision",
    );
  if (
    !Array.isArray(scene.viewBox) ||
    scene.viewBox.length !== 4 ||
    !scene.viewBox.every(Number.isFinite)
  )
    invalid("Invalid viewBox");
  const [left, top, w, h] = scene.viewBox;
  if (w <= 0 || h <= 0) invalid("Invalid frame");
  const { theme, opacity } = palette(graph);
  const refs = new Set<string>(),
    ids = new Set<string>();
  function attrs(props: Layer["attrs"]) {
    if (!props || typeof props !== "object" || Array.isArray(props))
      invalid("Expected attributes");
    const style: string[] = [];
    const attributes = Object.entries(props)
      .map(([key, value]) => {
        if (typeof value !== "string") invalid(key);
        if (key === "mix-blend-mode" && value === "multiply") {
          style.push("mix-blend-mode:multiply");
          return "";
        }
        if (key === "white-space" && (value === "pre" || value === "normal")) {
          style.push("white-space:" + value);
          return "";
        }
        if (paint.has(key)) {
          value = paintToken(value, theme, opacity);
          const ref = /^url\(#([\w-]+)\)$/.exec(value);
          if (ref) refs.add(ref[1]);
          else if (
            !/^(?:none|transparent|black|yellow|white|#[a-f\d]{3,8}|rgba?\([\d., %]+\))$/i.test(
              value,
            )
          )
            invalid(key);
        } else if (
          !keys.has(key) ||
          !/^[\w .,()%"'\s+-]*$/.test(value) ||
          /url\s*\(/i.test(value)
        )
          invalid(key);
        if (key === "id") {
          if (!/^[\w-]+$/.test(value) || ids.has(value))
            invalid("Invalid resource ID");
          ids.add(value);
        }
        return " " + key + '="' + escape(value) + '"';
      })
      .join("");
    return (
      attributes + (style.length ? ' style="' + style.join(";") + '"' : "")
    );
  }
  function layers(list: Layer[], depth: number): string {
    if (!Array.isArray(list) || depth > 64) invalid("Invalid layer hierarchy");
    return list
      .map((l) => {
        if (!l || !primitives.includes(l.type)) invalid("Unknown primitive");
        let label: unknown = l.text ?? "";
        if (l.field !== undefined) {
          if (!Array.isArray(l.field)) invalid("Invalid field path");
          label = graph;
          for (const key of l.field) {
            if (
              typeof key !== "string" ||
              !label ||
              typeof label !== "object" ||
              !Object.hasOwn(label, key)
            )
              invalid("Unknown field");
            label = Reflect.get(label, key);
          }
        }
        if (typeof label !== "string") invalid("Expected a string label");
        return (
          "<" +
          l.type +
          attrs(l.attrs) +
          ">" +
          escape(label) +
          layers(l.children ?? [], depth + 1) +
          "</" +
          l.type +
          ">"
        );
      })
      .join("");
  }
  if (
    ["width", "height", "viewBox"].some((k) =>
      Object.hasOwn(scene.attrs ?? {}, k),
    )
  )
    invalid("Frame already defined");
  const root = attrs(scene.attrs),
    content = layers(scene.children, 0);
  for (const ref of refs)
    if (!ids.has(ref)) invalid("Unresolved resource " + ref);
  const frame = [
    left - v.x / v.zoom,
    top - v.y / v.zoom,
    w / v.zoom,
    h / v.zoom,
  ];
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    w +
    '" height="' +
    h +
    '" viewBox="' +
    frame.join(" ") +
    '" role="img" aria-label="' +
    escape(graph.id) +
    '"' +
    root +
    ">" +
    content +
    "</svg>"
  );
}
