/** Fixed card.ts / labelHelper placement relative to the authored node center.
 * HTML foreignObject starts at the measured box corner; SVG text is already
 * horizontally centered by Mermaid's text/tspan attributes. */
export function flowCardLabelTranslation(
  label: { width: number; height: number },
  useHtmlLabels: boolean,
): { x: number; y: number } {
  return { x: useHtmlLabels ? -label.width / 2 : 0, y: -label.height / 2 };
}
