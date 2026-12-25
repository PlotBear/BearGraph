/** Pinned Mermaid 12.2.0 taggedWaveEdgedRectangle.ts label origin.
 * Author bounds must not be passed as node.width/height. */
export function flowTaggedDocumentPadding(config: unknown): number {
  const record = (v: unknown): Record<string, unknown> | undefined =>
    v !== null && typeof v === "object" && !Array.isArray(v)
      ? (v as Record<string, unknown>)
      : undefined;
  const value = record(record(config)?.flowchart)?.padding;
  // Tagged Document has no neo-specific override; FlowDB uses padding || 8.
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value || 8
    : 15;
}

export function flowTaggedDocumentLabelReference(
  label: {
    x: number;
    y: number;
    width: number;
    height: number;
    left?: number;
    top?: number;
  },
  config?: unknown,
): {
  padding: number;
  w: number;
  h: number;
  outerY: number;
  labelOrigin: { x: number; y: number };
} {
  if (
    ![label.x, label.y, label.width, label.height].every(Number.isFinite) ||
    label.width < 0 ||
    label.height < 0 ||
    (label.left !== undefined && !Number.isFinite(label.left)) ||
    (label.top !== undefined && !Number.isFinite(label.top))
  )
    throw new Error("FLOW_TAGGED_LABEL: invalid label box");
  const padding = flowTaggedDocumentPadding(config);
  const w = label.width + padding * 2,
    h = label.height + padding * 2,
    outerY = -h / 16;
  return {
    padding,
    w,
    h,
    outerY,
    labelOrigin: {
      x: -w / 2 + padding - (label.x - (label.left ?? 0)),
      y: -h / 2 + padding + outerY - (label.y - (label.top ?? 0)),
    },
  };
}
