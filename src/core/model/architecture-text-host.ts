import {
  type ArchitectureNumericTextRequest,
  type ArchitectureNumericTextMetrics,
} from "./architecture-drawing-types.js";

/** Minimal structural capability: graph-model has no DOM or native addon dependency. */
interface TextContext {
  font: string;
  textAlign: string;
  direction: string;
  textBaseline: string;
  measureText(text: string): {
    width: number;
    actualBoundingBoxLeft: number;
    actualBoundingBoxRight: number;
    actualBoundingBoxAscent: number;
    actualBoundingBoxDescent: number;
    fontBoundingBoxAscent: number;
    fontBoundingBoxDescent: number;
  };
}

export type ArchitectureTextMeasure = (
  request: ArchitectureNumericTextRequest,
) => ArchitectureNumericTextMetrics;

export function architectureCanvasTextMeasure(
  context: TextContext,
): ArchitectureTextMeasure {
  const cache = new Map<string, ArchitectureNumericTextMetrics>();
  return (request) => {
    const key = JSON.stringify(request),
      previous = cache.get(key);
    if (previous) return previous;
    context.font = `${request.fontWeight} ${request.fontSizePx}px ${request.fontFamily}`;
    context.textAlign = "left";
    context.direction = "ltr";
    context.textBaseline = "alphabetic";
    const m = context.measureText(request.text),
      ink = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent > 0;
    context.textBaseline = "middle";
    const middle = context.measureText(request.text);
    context.textBaseline = "alphabetic";
    const value = {
      advance: m.width,
      left: ink ? -m.actualBoundingBoxLeft : 0,
      right: ink ? m.actualBoundingBoxRight : m.width,
      ascent: ink ? m.actualBoundingBoxAscent : m.fontBoundingBoxAscent,
      descent: ink ? m.actualBoundingBoxDescent : m.fontBoundingBoxDescent,
      baselineOffset:
        request.dominantBaseline === "middle"
          ? m.actualBoundingBoxAscent - middle.actualBoundingBoxAscent
          : 0,
    };
    // A document owner may outlive many edits. Keep current facts bounded and
    // immutable so one consumer cannot poison another request's measurements.
    if (cache.size >= 512) cache.delete(cache.keys().next().value!);
    const result = Object.freeze(value);
    cache.set(key, result);
    return result;
  };
}

interface TextDocument {
  createElement(tag: "canvas"): { getContext(kind: "2d"): TextContext | null };
}

/** Owning browser document is explicit when available; no detached SVG probes. */
export function architectureDocumentTextMeasure(
  owner: TextDocument,
): ArchitectureTextMeasure {
  const context = owner?.createElement("canvas").getContext("2d");
  if (!context)
    throw Error("ARCHITECTURE_NUMERIC: host text measurement required");
  return architectureCanvasTextMeasure(context);
}
