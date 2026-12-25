/** Restore entities before the official parser/sanitizer, not after Markdown.
 * One scan protects literal Mermaid entity syntax without reprocessing output.
 * HTML hexadecimal entities use decimal because #x...; is a named Mermaid
 * entity, not a hexadecimal numeric one.
 */
export function agentflowLabelSource(value: string): string {
  return value.replace(
    /&#x([\da-f]+);|&#(\d+);|&([a-z][\da-z]*);|#\w+;/gi,
    (
      entity,
      hex: string | undefined,
      decimal: string | undefined,
      name: string | undefined,
    ) => {
      if (hex !== undefined) return `#${Number.parseInt(hex, 16)};`;
      if (decimal !== undefined) return `#${decimal};`;
      if (name !== undefined) return `#${name};`;
      return `#35;${entity.slice(1)}`;
    },
  );
}
