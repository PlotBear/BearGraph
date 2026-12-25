import { readFlowResourceMetadata } from "../domain/flow-resource.js";

/** Source fragment only. The document emitter remains to-mermaid.ts. */
export function flowResourceSource(
  data: Readonly<Record<string, unknown>>,
  quote: (value: string) => string,
): string | undefined {
  const metadata = readFlowResourceMetadata(data);
  if (!metadata) return undefined;
  const fields: string[] = [];
  for (const [key, value] of Object.entries(metadata)) {
    if (key === "shape") continue;
    fields.push(
      `${key}: ${typeof value === "number" ? String(value) : quote(String(value))}`,
    );
  }
  if (data.label !== "") {
    fields.push(`label: ${quote(String(data.label))}`);
    if (data.labelType !== "markdown") fields.push("labelType: text");
  }
  return `@{ ${fields.join(", ")} }`;
}
