import { type FlowDetailRectanglePresentation } from "./flow-detail-rectangle-presentation.js";
import { type SharedLayoutSnapshot } from "./v1/layout-snapshot.js";

export interface FlowDetailRectangleLayoutPaint {
  readonly presentation: FlowDetailRectanglePresentation;
  readonly x: number;
  readonly y: number;
  readonly visualPoints: readonly { readonly x: number; readonly y: number }[];
}

/** Parts are normalized/cloned downstream. Bind the exact snapshot identity,
 * not the identity of a leaf. This private view carrier is not serialized. */
const bindings = new WeakMap<
  SharedLayoutSnapshot,
  ReadonlyMap<string, FlowDetailRectangleLayoutPaint>
>();

export function readFlowDetailRectangleLayoutPaint(
  snapshot: SharedLayoutSnapshot,
): ReadonlyMap<string, FlowDetailRectangleLayoutPaint> | undefined {
  return bindings.get(snapshot);
}
