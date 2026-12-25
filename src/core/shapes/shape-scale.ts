/** Authored body geometry basis. Glyphs use affine XY scaling; text keeps its font size. */
export interface ShapeScaleBasis {
  readonly baseWidth: number;
  readonly baseHeight: number;
}

/** Move the glyph box's center with the body without stretching its glyphs. */
export function scaledLabelAnchor(
  anchor: number,
  glyphCenter: number,
  ratio: number,
): number {
  return (anchor + glyphCenter) * ratio - glyphCenter;
}

export function readShapeScale(layout: unknown): ShapeScaleBasis | undefined {
  if (!layout || typeof layout !== "object" || Array.isArray(layout))
    return undefined;
  const raw = (layout as Record<string, unknown>).shapeScale;
  if (raw === undefined) return undefined;
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw Error("INVALID_SHAPE_SCALE");
  const { baseWidth, baseHeight } = raw as Record<string, unknown>;
  if (
    typeof baseWidth !== "number" ||
    typeof baseHeight !== "number" ||
    !Number.isFinite(baseWidth) ||
    !Number.isFinite(baseHeight) ||
    baseWidth <= 0 ||
    baseHeight <= 0 ||
    Object.keys(raw).some((key) => key !== "baseWidth" && key !== "baseHeight")
  )
    throw Error("INVALID_SHAPE_SCALE");
  return { baseWidth, baseHeight };
}
