import { type FlowchartTypographyV1 } from "../domain/graph-json-v1/types.js";

const reserved = new Set([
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

const family = (value: string) =>
  value === value.trim() &&
  value.length <= 1024 &&
  /^[A-Za-z0-9_ -]+$/.test(value) &&
  !reserved.has(value);

/** Emit typed facts; canonical class/inline order remains explicit in GraphJSON. */
export function flowAuthorTypographyDeclarations(
  value?: FlowchartTypographyV1,
): readonly string[] {
  if (!value) return [];
  const result: string[] = [];
  if (value.fontFamily !== undefined) {
    if (!family(value.fontFamily))
      throw Error("FLOWCHART_AUTHOR_TYPOGRAPHY_INVALID");
    result.push("font-family:" + value.fontFamily);
  }
  if (value.fontSizePt !== undefined) {
    const size = (value.fontSizePt * 4) / 3;
    if (!Number.isFinite(size) || size < 0)
      throw Error("FLOWCHART_AUTHOR_TYPOGRAPHY_INVALID");
    // CSS/Mermaid boundaries use pixels; canonical storage remains in points.
    result.push("font-size:" + size + "px");
  }
  if (value.fontWeight !== undefined) {
    if (
      !["bolder", "lighter"].includes(String(value.fontWeight)) &&
      (typeof value.fontWeight !== "number" ||
        !Number.isFinite(value.fontWeight) ||
        value.fontWeight < 1 ||
        value.fontWeight > 1000)
    )
      throw Error("FLOWCHART_AUTHOR_TYPOGRAPHY_INVALID");
    result.push("font-weight:" + value.fontWeight);
  }
  if (value.fontStyle !== undefined) {
    if (!["normal", "italic", "oblique"].includes(value.fontStyle))
      throw Error("FLOWCHART_AUTHOR_TYPOGRAPHY_INVALID");
    result.push("font-style:" + value.fontStyle);
  }
  return result;
}
