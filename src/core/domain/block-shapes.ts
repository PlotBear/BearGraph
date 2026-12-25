/** Semantic tokens observed in the fixed Mermaid 12.2.0 block grammar. */
export const BLOCK_SHAPES = Object.freeze([
  "square",
  "round",
  "stadium",
  "subroutine",
  "cylinder",
  "circle",
  "rect_left_inv_arrow",
  "diamond",
  "hexagon",
  "lean_right",
  "lean_left",
  "trapezoid",
  "inv_trapezoid",
  "doublecircle",
  "block_arrow",
] as const);

export type BlockShape = (typeof BLOCK_SHAPES)[number];

export const BLOCK_ARROW_DIRECTIONS = Object.freeze([
  "right",
  "left",
  "up",
  "down",
  "x",
  "y",
] as const);

export function isBlockShape(value: unknown): value is BlockShape {
  return (
    typeof value === "string" &&
    (BLOCK_SHAPES as readonly string[]).includes(value)
  );
}

export function blockShapeMetadataIssue(
  shape: unknown,
  directions: unknown,
): string | undefined {
  if (shape !== undefined && !isBlockShape(shape))
    return "Unknown official block shape.";
  if (shape !== "block_arrow")
    return directions === undefined
      ? undefined
      : "Directions belong only to block_arrow.";
  if (
    !Array.isArray(directions) ||
    directions.length === 0 ||
    !directions.every(
      (value) =>
        typeof value === "string" &&
        (BLOCK_ARROW_DIRECTIONS as readonly string[]).includes(value),
    )
  ) {
    return "Block arrows require nonempty official directions: right, left, up, down, x or y.";
  }
  return undefined;
}
