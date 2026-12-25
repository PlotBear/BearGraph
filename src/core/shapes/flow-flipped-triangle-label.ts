function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/** Fixed Mermaid 12.2.0 config default is 15; flowDb uses `padding || 8`.
 * Invalid config is outside the official contract: retain the safe default.
 * Values are author pixels; callers convert units exactly once.
 */
function padding(config?: unknown): number {
  const value = record(record(config)?.flowchart)?.padding;
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value || 8
    : 15;
}

/** Exact label group translation from flippedTriangle.ts. HTML DOMRect has
 * x=left/y=top; an SVG bbox has no left/top and requires both compensations.
 * The effective bbox must come from labelHelper, including minWidth adjustment.
 * Exported for measured-layout consumers; the current manual-bounds renderers
 * use line boxes until that measurement pipeline is integrated.
 */
export function flowFlippedTriangleLabelTranslation(
  side: number,
  bbox: { x: number; y: number; width: number; left?: number; top?: number },
  config?: unknown,
): { x: number; y: number } {
  return {
    x: -bbox.width / 2 - (bbox.x - (bbox.left ?? 0)),
    y: -side / 2 + padding(config) / 2 + (bbox.y - (bbox.top ?? 0)),
  };
}
