/** Source-only workaround for Mermaid 12.2's nonfinite empty-frame bounds.
 * Visibility retains official layout, while exact event selectors spare real
 * notes. This suffix is removed from accepted source config on reimport. */
const marker = "\n/* peabear:sequence-empty-layout:v1 */\n";

const rule = (index: number) =>
  `g[data-et="note"][data-id="i${index}"] { visibility: hidden; }`;

export function sequenceEmptyLayoutCss(indices: readonly number[]): string {
  return indices.length ? marker + indices.map(rule).join("\n") : "";
}
