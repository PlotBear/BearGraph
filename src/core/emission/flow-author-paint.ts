import { type ComponentStyleV1 } from "../domain/graph-json-v1/types.js";

// Pinned Flowchart style grammar accepts atomic color tokens, not CSS functions
// or quoted strings. Reject unrepresentable canonical values before emitting
// invalid Mermaid or accidentally introducing a second declaration.
const colorToken =
  /^(?:#[0-9a-f]{3}(?:[0-9a-f]|[0-9a-f]{3}|[0-9a-f]{5})?|[a-z]+)$/i;

const reservedColorTokens = new Set([
  "end",
  "subgraph",
  "graph",
  "flowchart",
  "classDef",
  "class",
  "click",
  "linkStyle",
  "interpolate",
]);

const representableColor = (value: string) =>
  colorToken.test(value) && !reservedColorTokens.has(value);

/** Sole emitter helper. Serialize only canonical author facts supported by the
 * pinned official style grammar; never inject source or hidden classes. */
export function flowAuthorPaintDeclarations(
  style: ComponentStyleV1,
): readonly string[] {
  const out: string[] = [];
  for (const [field, key] of [
    ["fill", "fill"],
    ["stroke", "stroke"],
    ["textColor", "color"],
  ] as const) {
    const value = style[field];
    if (value !== undefined) {
      if (typeof value !== "string" || !representableColor(value))
        throw Error("FLOWCHART_AUTHOR_PAINT_INVALID");
      out.push(key + ":" + value);
    }
  }
  for (const [field, key] of [
    ["strokeWidth", "stroke-width"],
    ["fillOpacity", "fill-opacity"],
    ["strokeOpacity", "stroke-opacity"],
  ] as const) {
    const n = style[field];
    if (n !== undefined) {
      if (!Number.isFinite(n) || n < 0 || (field !== "strokeWidth" && n > 1))
        throw Error("FLOWCHART_AUTHOR_PAINT_INVALID");
      out.push(key + ":" + String(n) + (field === "strokeWidth" ? "px" : ""));
    }
  }
  if (style.strokeDasharray !== undefined) {
    if (
      !Array.isArray(style.strokeDasharray) ||
      style.strokeDasharray.length > 256 ||
      style.strokeDasharray.some((n) => !Number.isFinite(n) || n < 0)
    )
      throw Error("FLOWCHART_AUTHOR_PAINT_INVALID");
    out.push(
      "stroke-dasharray:" +
        (style.strokeDasharray.length
          ? style.strokeDasharray.join(" ")
          : "none"),
    );
  }
  return out;
}
