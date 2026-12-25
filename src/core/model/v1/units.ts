/** Fixed CSS unit conversion for business font sizes. Font identity is deliberately absent. */
export const POINTS_PER_INCH = 72 as const;

export const CSS_PIXELS_PER_INCH = 96 as const;

export const PT_TO_PX = CSS_PIXELS_PER_INCH / POINTS_PER_INCH;

function assertPositiveFinite(
  value: unknown,
  name: string,
): asserts value is number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(
      `INVALID_FONT_SIZE: ${name} must be a finite positive number`,
    );
  }
}

/** Converts a persisted business font size in points to runtime CSS pixels. */
export function ptToPx(fontSizePt: number): number {
  assertPositiveFinite(fontSizePt, "fontSizePt");
  return fontSizePt * PT_TO_PX;
}
