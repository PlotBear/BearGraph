import { type GraphJsonV1 } from "../domain/graph-json-v1/types.js";
import { flowchartStylesIssues } from "../domain/graph-json-v1/flowchart-styles.js";

/** Author declarations only: temporary presentation input, never computed ink
 * or a new persisted GraphJson/T37 field. */
export interface FlowLabelAuthorTextPaint {
  readonly color?: string;
  readonly classColors: readonly string[];
}

function fail(reason: string): never {
  throw new Error(`FLOW_LABEL_AUTHOR_INK: ${reason}`);
}

const color = (value: unknown): value is string =>
  typeof value === "string" &&
  /^(?:#[0-9a-f]{3,4}|#[0-9a-f]{6}|#[0-9a-f]{8}|[a-z]{3,20})$/i.test(value) &&
  !/^(?:currentcolor|inherit|initial|unset|revert|none)$/i.test(value);

/** Scalar context keeps request/snapshot equality exact, including class
 * definition order. Canonical JSON rejects duplicate/unknown fields as well as
 * arbitrary CSS and oversized inputs before DOM work. */
export function parseFlowLabelAuthorTextPaint(
  value: string,
): FlowLabelAuthorTextPaint | undefined {
  if (value === "") return undefined;
  if (typeof value !== "string" || value.length > 32768)
    fail("invalid context size");
  let parsed: FlowLabelAuthorTextPaint;
  try {
    parsed = JSON.parse(value);
  } catch {
    return fail("invalid context JSON");
  }
  if (
    !parsed ||
    typeof parsed !== "object" ||
    Array.isArray(parsed) ||
    Object.keys(parsed).some(
      (key) => !["color", "classColors"].includes(key),
    ) ||
    (parsed.color !== undefined && !color(parsed.color)) ||
    !Array.isArray(parsed.classColors) ||
    parsed.classColors.length > 4096 ||
    !parsed.classColors.every(color)
  )
    fail("unsupported author color context");
  const normalized = {
    ...(parsed.color === undefined ? {} : { color: parsed.color }),
    classColors: parsed.classColors,
  };
  if (JSON.stringify(normalized) !== value) fail("noncanonical context");
  return Object.freeze({
    ...normalized,
    classColors: Object.freeze([...parsed.classColors]),
  });
}

export function flowLabelAuthorTextPaint(
  graph: GraphJsonV1,
  componentId: string,
): string {
  const component = graph.components.find((c) => c.id === componentId);
  if (
    !component ||
    graph.metadata.diagramType !== "flowchart" ||
    component.semanticFamily !== "flowchart" ||
    component.semanticKind !== "node"
  )
    fail("wrong component owner");
  const table = graph.metadata.flowchartStyles;
  let classColors: string[] = [];
  if (table) {
    const binding = table.nodes.filter((n) => n.componentId === componentId);
    if (binding.length !== 1 || flowchartStylesIssues(graph).length)
      fail("missing, duplicate or stale author binding");
    const active = new Set(["default", ...binding[0]!.classes]);
    classColors = table.classes
      .filter((c) => active.has(c.name) && c.paint.textColor !== undefined)
      .map((c) => c.paint.textColor!);
  }
  const value =
    component.style.textColor === undefined && !classColors.length
      ? ""
      : JSON.stringify({
          ...(component.style.textColor === undefined
            ? {}
            : { color: component.style.textColor }),
          classColors,
        });
  parseFlowLabelAuthorTextPaint(value);
  return value;
}
