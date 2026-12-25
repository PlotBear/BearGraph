import { type GraphJsonV1, type JsonObject } from "./types.js";
import { type ValidationIssue } from "./diagnostics.js";

/** Exact declarations supported by the pinned State comma-separated grammar. */
export const isStateStyleName = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_]+$/.test(value);

export const isStateStyleDeclaration = (value: unknown): value is string =>
  typeof value === "string" &&
  value === value.trim() &&
  /^[^\r\n\u0000,;]+:[^\r\n\u0000,;]+$/.test(value);

export function stateStyleDataValid(data: JsonObject): boolean {
  return (
    (data.classNames === undefined ||
      (Array.isArray(data.classNames) &&
        data.classNames.every(isStateStyleName))) &&
    (data.inlineStyles === undefined ||
      (Array.isArray(data.inlineStyles) &&
        data.inlineStyles.every(isStateStyleDeclaration)))
  );
}

export function stateStylesIssues(
  graph: Pick<GraphJsonV1, "metadata" | "components">,
): readonly ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (message: string, jsonPointer: string) =>
    issues.push({
      code: "STATE_AUTHOR_STYLES_INVALID",
      severity: "error",
      message,
      jsonPointer,
    });
  const table = graph.metadata.stateStyles;
  if (table !== undefined && graph.metadata.diagramType !== "state")
    add(
      "State author styles require a State document.",
      "/metadata/stateStyles",
    );
  if (graph.metadata.diagramType !== "state") return issues;
  for (const [index, component] of graph.components.entries()) {
    if (!stateStyleDataValid(component.data))
      add(
        "State class names and inline declarations must be ordered grammar-safe strings.",
        `/components/${index}/data`,
      );
    if (
      ["state.note", "state.parallel-region", "state.terminator"].includes(
        component.kind,
      ) &&
      ((Array.isArray(component.data.classNames) &&
        component.data.classNames.length) ||
        (Array.isArray(component.data.inlineStyles) &&
          component.data.inlineStyles.length))
    ) {
      add(
        "Generated annotations, regions and terminators cannot be author style command targets.",
        `/components/${index}/data`,
      );
    }
  }
  if (!table) return issues;
  const classNames = new Set<string>(),
    unboundIds = new Set<string>();
  for (const [index, entry] of table.classes.entries()) {
    if (
      !isStateStyleName(entry.name) ||
      classNames.has(entry.name) ||
      !entry.declarations.length ||
      !entry.declarations.every(isStateStyleDeclaration)
    )
      add(
        "Class definitions require distinct names and original ordered declarations.",
        `/metadata/stateStyles/classes/${index}`,
      );
    classNames.add(entry.name);
  }
  for (const [index, binding] of table.unbound.entries()) {
    if (
      !isStateStyleName(binding.id) ||
      unboundIds.has(binding.id) ||
      !binding.classNames.every(isStateStyleName) ||
      !binding.inlineStyles.every(isStateStyleDeclaration) ||
      (!binding.classNames.length && !binding.inlineStyles.length)
    )
      add(
        "Unbound author records require distinct ids and nonempty valid author intent.",
        `/metadata/stateStyles/unbound/${index}`,
      );
    unboundIds.add(binding.id);
  }
  return issues;
}
