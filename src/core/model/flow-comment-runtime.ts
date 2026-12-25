import {
  type GraphJsonV1,
  type ComponentV1,
} from "../domain/graph-json-v1/types.js";
import {
  type FlowLabelDomEntry,
  flowLabelRequestForComponent,
} from "./flow-label-renderings.js";
import {
  canonicalFlowCommentShape,
  type FlowCommentInput,
  type FlowCommentGeometry,
  createFlowCommentGeometry,
  type FlowCommentBounds,
  projectFlowCommentGeometry,
} from "../shapes/flow-comment-geometry.js";
import { flowCommentShape } from "./v1/flow-comment-vector.js";
import { validateFlowLabelMeasurement } from "./flow-label-measurement.js";
import { flowTerminalPaint } from "../shapes/flow-shape-geometry.js";
import { flowchartThemePaintConfig } from "../domain/diagram-theme-config.js";
import { resolveDiagramTheme } from "../domain/diagram-themes.js";
import { readShapeScale } from "../shapes/shape-scale.js";

const fail: (reason: string) => never = (reason: string): never => {
  throw new Error(`FLOW_COMMENT_RUNTIME: ${reason}`);
};

const record = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};

/** Pinned merged flowchart defaults, then FlowDB's `padding || 8` rule.
 * Diagram-specific look overrides root look, as in the existing config adapter.
 * Unknown/handDrawn contexts fail rather than silently substituting classic. */
export function flowCommentUpstreamPolicy(
  config?: unknown,
): Readonly<{ padding: number; look: "classic" | "neo" }> {
  const root = record(config),
    flow = record(root.flowchart),
    padding = flow.padding ?? 15,
    look = flow.look ?? root.look ?? "neo";
  if (
    typeof padding !== "number" ||
    !Number.isFinite(padding) ||
    padding < 0 ||
    (look !== "classic" && look !== "neo")
  )
    fail("unsupported upstream padding/look");
  return Object.freeze({ padding: padding || 8, look });
}

export interface FlowCommentRuntime {
  readonly shape: NonNullable<ReturnType<typeof canonicalFlowCommentShape>>;
  readonly input: FlowCommentInput;
  readonly geometry: FlowCommentGeometry;
  readonly source: ComponentV1;
  readonly paint: Readonly<{ fill: string; stroke: string }>;
}

/** Runtime-only association. Neither this value nor its bbox is GraphJson truth. */
export function flowCommentRuntimeForComponent(
  graph: GraphJsonV1,
  id: string,
  entry: Pick<FlowLabelDomEntry, "request" | "measurement">,
): FlowCommentRuntime {
  const matches = graph.components.filter((c) => c.id === id),
    source = matches[0];
  if (matches.length !== 1 || !source || !flowCommentShape(source))
    fail("missing or unsupported component");
  let context: unknown;
  try {
    context = JSON.parse(entry.request.presentationKey);
  } catch {
    fail("invalid presentation owner");
  }
  if (
    !Array.isArray(context) ||
    context.length !== 3 ||
    context[0] !== "flow-graph-component-v1" ||
    typeof context[1] !== "string" ||
    context[2] !== id
  )
    fail("different presentation owner");
  const expected = flowLabelRequestForComponent(graph, id, context[1]);
  if (
    Object.keys(entry.request).length !== Object.keys(expected).length ||
    Object.entries(expected).some(
      ([key, value]) => entry.request[key as keyof typeof expected] !== value,
    )
  )
    fail("stale label presentation");
  validateFlowLabelMeasurement(expected, entry.measurement);
  const shape = flowCommentShape(source)!,
    input = Object.freeze({
      bbox: Object.freeze({ ...entry.measurement.bbox }),
      ...flowCommentUpstreamPolicy(graph.metadata.mermaidConfig?.value),
    });
  const paint = flowTerminalPaint(
    {},
    flowchartThemePaintConfig(
      graph.metadata.mermaidConfig?.value,
      resolveDiagramTheme(graph.metadata.diagramTheme),
    ),
  );
  return Object.freeze({
    shape,
    input,
    source,
    paint: Object.freeze({ fill: paint.fill, stroke: paint.stroke }),
    geometry: createFlowCommentGeometry(shape, input),
  });
}

/** Exact affine label replay into saved bounds; no rewrap or fresh text layout. */
export function flowCommentLabelMatrix(
  runtime: FlowCommentRuntime,
  bounds: FlowCommentBounds,
) {
  const projected = projectFlowCommentGeometry(
    runtime.geometry,
    bounds.width,
    bounds.height,
    bounds.x,
    bounds.y,
  );
  if (runtime.shape === "bang") {
    // The concave contour can be stretched, but glyphs must stay proportional.
    // Keep the measured font size unless the text exceeds the inner safe area.
    const box = runtime.input.bbox;
    const scale = Math.min(
      1,
      box.width ? (bounds.width * 0.72) / box.width : 1,
      box.height ? (bounds.height * 0.65) / box.height : 1,
    );
    return Object.freeze({
      a: scale,
      b: 0,
      c: 0,
      d: scale,
      e: bounds.x + bounds.width / 2 - scale * (box.x + box.width / 2),
      f: bounds.y + bounds.height / 2 - scale * (box.y + box.height / 2),
    });
  }
  const basis = readShapeScale(runtime.source.layout);
  const a = basis
    ? basis.baseWidth / runtime.geometry.nodeBounds.width
    : projected.scaleX;
  const d = basis
    ? basis.baseHeight / runtime.geometry.nodeBounds.height
    : projected.scaleY;
  const cx = runtime.input.bbox.x + runtime.input.bbox.width / 2,
    cy = runtime.input.bbox.y + runtime.input.bbox.height / 2;
  return Object.freeze({
    a,
    b: 0,
    c: 0,
    d,
    e:
      bounds.x +
      bounds.width / 2 +
      projected.scaleX * (runtime.geometry.labelTransform.x + cx) -
      a * cx,
    f:
      bounds.y +
      bounds.height / 2 +
      projected.scaleY * (runtime.geometry.labelTransform.y + cy) -
      d * cy,
  });
}

export const flowCommentMatrixAttribute = (
  m: ReturnType<typeof flowCommentLabelMatrix>,
): string => `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`;

export function flowCommentPaintBounds(
  runtime: FlowCommentRuntime,
  bounds: FlowCommentBounds,
): FlowCommentBounds {
  const a = bounds.width / runtime.geometry.nodeBounds.width,
    d = bounds.height / runtime.geometry.nodeBounds.height,
    b = runtime.geometry.paintBounds;
  return {
    x: bounds.x + bounds.width / 2 + b.x * a,
    y: bounds.y + bounds.height / 2 + b.y * d,
    width: b.width * a,
    height: b.height * d,
  };
}
