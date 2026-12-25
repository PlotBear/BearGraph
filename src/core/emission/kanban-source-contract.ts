export const KANBAN_OFFICIAL_PRIORITIES = Object.freeze([
  "Very Low",
  "Low",
  "Medium",
  "High",
  "Very High",
] as const);

export type KanbanOfficialPriority =
  (typeof KANBAN_OFFICIAL_PRIORITIES)[number];

const fail = (message: string): never => {
  throw new TypeError("MERMAID_KANBAN_SOURCE_UNREPRESENTABLE: " + message);
};

/** Ordinary plain source text; unsupported markup/escaping is never rewritten. */
export function kanbanSourceText(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value !== value.trim() ||
    /[\r\n"\\#<>\[\]{}@`*\u0000-\u001f]/.test(value)
  )
    return fail("ordinary exact single-line text required");
  return value;
}

export function kanbanPriority(value: unknown): KanbanOfficialPriority {
  if (
    typeof value !== "string" ||
    !(KANBAN_OFFICIAL_PRIORITIES as readonly string[]).includes(value)
  )
    return fail(
      "official priority required; legacy values remain unchanged and need an explicit migration decision",
    );
  return value as KanbanOfficialPriority;
}
