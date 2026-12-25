/** Pinned trapezoidalPentagon uses labelHelper without additional offsets.
 * Placement is relative to the authored center, independent of manual bounds. */
export function flowNotchedPentagonLabelTranslation(
  label: { width: number; height: number },
  useHtmlLabels: boolean,
): { x: number; y: number } {
  return { x: useHtmlLabels ? -label.width / 2 : 0, y: -label.height / 2 };
}
