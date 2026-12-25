/** Seven forms documented and rendered by the pinned Mermaid 12.2.0 mindmap. */
export const MINDMAP_SHAPES = Object.freeze([
  "default",
  "rect",
  "rounded-rect",
  "circle",
  "cloud",
  "bang",
  "hexagon",
] as const);

export type MindmapShape = (typeof MINDMAP_SHAPES)[number];

export function isMindmapShape(value: unknown): value is MindmapShape {
  return (
    typeof value === "string" &&
    (MINDMAP_SHAPES as readonly string[]).includes(value)
  );
}

/** Compatibility reads only: never expose these as additional authoring choices. */
export function resolveMindmapShape(value: unknown): MindmapShape {
  if (isMindmapShape(value)) return value;
  if (value === "rounded" || value === "roundedRect") return "rounded-rect";
  // Old generic C-palette incorrectly wrote agentflow aliases. Its emitter
  // treated both as default; preserve those existing documents explicitly.
  if (value === "task" || value === "refdoc") return "default";
  throw new Error(
    "INVALID_MINDMAP_SHAPE: unknown official or explicit legacy shape",
  );
}
