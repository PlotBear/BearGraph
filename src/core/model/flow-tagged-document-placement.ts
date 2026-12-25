import {
  type FlowLabelRequest,
  type FlowLabelMeasurement,
  validateFlowLabelMeasurement,
} from "./flow-label-measurement.js";
import { flowTaggedDocumentLabelReference } from "../shapes/flow-tagged-document-label.js";

/** Target-local measured fact, carried only in temporary DOM leases/snapshots.
 * Like the label bbox, this does not authenticate a live owner or font file.
 * Node replays the measured bounds; it must not guess browser float values. */
export interface FlowTaggedDocumentPlacement {
  readonly kind: "flow-tagged-document-placement-v1";
  readonly requestKey: string;
  readonly contextKey: string;
  readonly bounds: Readonly<{
    x: number;
    y: number;
    width: number;
    height: number;
  }>;
}

const fail = (reason: string): never => {
  throw new Error(`FLOW_TAGGED_PLACEMENT: ${reason}`);
};

const context = (
  request: FlowLabelRequest,
  measurement: FlowLabelMeasurement,
  config: unknown,
): string => {
  validateFlowLabelMeasurement(request, measurement);
  const b = measurement.bbox,
    r = flowTaggedDocumentLabelReference(b, config);
  return JSON.stringify([
    "flow-tagged-document-placement-v1",
    request.key,
    r.padding,
    b.x,
    b.y,
    b.width,
    b.height,
    b.left ?? null,
    b.top ?? null,
  ]);
};

function exact(
  v: unknown,
  keys: readonly string[],
): asserts v is Record<string, unknown> {
  if (
    !v ||
    typeof v !== "object" ||
    Array.isArray(v) ||
    Object.keys(v).length !== keys.length ||
    Object.keys(v).some((k) => !keys.includes(k))
  )
    fail("unexpected fields");
}

export function assertFlowTaggedDocumentPlacement(
  request: FlowLabelRequest,
  measurement: FlowLabelMeasurement,
  config: unknown,
  value: unknown,
): asserts value is FlowTaggedDocumentPlacement {
  exact(value, ["kind", "requestKey", "contextKey", "bounds"]);
  if (
    value.kind !== "flow-tagged-document-placement-v1" ||
    value.requestKey !== request.key ||
    value.contextKey !== context(request, measurement, config)
  )
    fail("stale placement context");
  exact(value.bounds, ["x", "y", "width", "height"]);
  const b = value.bounds;
  if (
    ![b.x, b.y, b.width, b.height].every(
      (n) => typeof n === "number" && Number.isFinite(n),
    ) ||
    (b.width as number) <= 0 ||
    (b.height as number) <= 0
  )
    fail("invalid measured bounds");
}
