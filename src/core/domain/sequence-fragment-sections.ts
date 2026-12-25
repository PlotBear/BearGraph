type Row = Readonly<Record<string, unknown>>;

/** Official nonvisual section statements, derived from the parent fragment.
 * Their positions are authored event order, never parser indices or geometry. */
export function sequenceFragmentSectionKind(
  parent: Row | undefined,
): Readonly<{ token: string; type: number }> | undefined {
  if (parent?.type === "alt") {
    if ((parent.fragmentKind ?? "alt") === "alt")
      return { token: "else", type: 13 };
    if (parent.fragmentKind === "critical")
      return { token: "option", type: 28 };
  }
  if (
    parent?.type === "loop" &&
    (parent.fragmentKind === "par" || parent.fragmentKind === "par_over")
  )
    return { token: "and", type: 20 };
  return undefined;
}

export function validateSequenceFragmentSections(
  rows: readonly Row[],
  issue: (pointer: string, code: string, message: string) => void,
): void {
  const byId = new Map(rows.map((row) => [row.id, row]));
  for (const [index, row] of rows.entries()) {
    if (row.type !== "fragment-section") continue;
    if (typeof row.label !== "string")
      issue(
        `/objects/${index}/label`,
        "SEQUENCE_SECTION_INVALID",
        "A section label must be a string, including an official empty label.",
      );
    if (
      typeof row.fragmentId !== "string" ||
      !sequenceFragmentSectionKind(byId.get(row.fragmentId))
    ) {
      issue(
        `/objects/${index}/fragmentId`,
        "SEQUENCE_SECTION_INVALID",
        "A section requires a real alt, critical, par or par_over parent fragment.",
      );
    }
  }
  for (const [index, parent] of rows.entries()) {
    if (parent.type !== "alt") continue;
    const sections = rows.filter(
      (row) => row.type === "fragment-section" && row.fragmentId === parent.id,
    );
    // Old documents without explicit boundaries keep their historical list.
    // Do not pretend to recover content ownership that they never saved.
    if (!sections.length) continue;
    const expected = [parent.label, ...sections.map((row) => row.label)];
    const branches = parent.branches;
    if (
      !Array.isArray(branches) ||
      branches.length !== expected.length ||
      expected.some((label, i) => branches[i] !== label)
    ) {
      issue(
        `/objects/${index}/branches`,
        "SEQUENCE_SECTION_INVALID",
        "Explicit sections and the fragment branch labels must agree in authored order.",
      );
    }
  }
}
