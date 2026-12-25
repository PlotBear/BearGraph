/** Fixed shadedProcess.ts label placement relative to the authored outer center.
 * DOMRect left/top cancel HTML screen position; SVG bbox has neither and must
 * compensate both axes. The inner main rectangle center is four units right. */
export function flowLinedRectangleLabelTranslation(bbox: {
  x: number;
  y: number;
  width: number;
  height: number;
  left?: number;
  top?: number;
}): { x: number; y: number } {
  return {
    x: 4 - bbox.width / 2 - (bbox.x - (bbox.left ?? 0)),
    y: -bbox.height / 2 - (bbox.y - (bbox.top ?? 0)),
  };
}
