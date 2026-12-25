/** Pinned Mermaid 12.2.0 chunk-HAGFOTED.mjs bucket:727–777 and
 * linedCylinder helpers/handler:3148–3247. Final bounds are actual paint bounds,
 * NOT upstream node.width/node.height requests. No persisted derived state. */
export type FlowStorageDetailShape = "lin-cyl" | "bucket";

export interface FlowStoragePoint {
  readonly x: number;
  readonly y: number;
}

export interface FlowStorageBox {
  readonly width: number;
  readonly height: number;
}

export interface FlowStorageLabelBox extends FlowStorageBox {
  readonly x: number;
  readonly y: number;
  readonly left?: number;
  readonly top?: number;
}

export function isFlowStorageDetailShape(
  shape: unknown,
): shape is FlowStorageDetailShape {
  return shape === "lin-cyl" || shape === "bucket";
}

function checkBox(width: number, height: number): void {
  if (![width, height].every((n) => Number.isFinite(n) && n > 0))
    throw new Error("FLOW_STORAGE_DETAIL_INVALID_BOUNDS");
}

function checkLabel(label: FlowStorageBox): void {
  if (![label.width, label.height].every((n) => Number.isFinite(n) && n >= 0))
    throw new Error("FLOW_STORAGE_DETAIL_INVALID_LABEL");
}

/** Fixed width-derived radius in author px. The H/2 cap is ONLY a policy for
 * saved/manual flat boxes, which upstream natural sizing never produces. */
export function flowLinedCylinderMetrics(width: number, height: number) {
  checkBox(width, height);
  const rx = width / 2,
    ry = Math.min(height / 2, rx / (2.5 + width / 50));
  const sideHeight = height - 2 * ry;
  return { rx, ry, sideHeight, outerOffset: sideHeight * 0.1 };
}

export function flowStorageDetailLabelCenter(
  shape: FlowStorageDetailShape,
  width: number,
  height: number,
): FlowStoragePoint {
  checkBox(width, height);
  return {
    x: width / 2,
    y:
      height / 2 +
      (shape === "lin-cyl" ? flowLinedCylinderMetrics(width, height).ry : 0),
  };
}

/** Translate the measured label group from upstream labelHelper coordinates
 * into a top-left-local final paint box. bbox corrections are not discarded. */
export function flowStorageDetailLabelTranslation(
  shape: FlowStorageDetailShape,
  width: number,
  height: number,
  bbox: FlowStorageLabelBox,
): FlowStoragePoint {
  checkLabel(bbox);
  if (![bbox.x, bbox.y, bbox.left ?? 0, bbox.top ?? 0].every(Number.isFinite))
    throw new Error("FLOW_STORAGE_DETAIL_INVALID_LABEL");
  const center = flowStorageDetailLabelCenter(shape, width, height);
  return {
    x: center.x - bbox.width / 2 - (bbox.x - (bbox.left ?? 0)),
    y: center.y - bbox.height / 2 - (bbox.y - (bbox.top ?? 0)),
  };
}
