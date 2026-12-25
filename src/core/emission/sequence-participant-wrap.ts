/** Pinned sequenceDiagram.init promotes root true; root false does not override sequence.wrap. */
export function sequenceDefaultWrap(config: unknown): boolean {
  if (!config || typeof config !== "object" || Array.isArray(config))
    return false;
  const root = config as Record<string, unknown>;
  if (root.wrap === true) return true;
  const sequence = root.sequence;
  return (
    !!sequence &&
    typeof sequence === "object" &&
    !Array.isArray(sequence) &&
    (sequence as Record<string, unknown>).wrap === true
  );
}

export function sequenceParticipantWrap(
  row: Readonly<Record<string, unknown>>,
  config: unknown,
): boolean {
  if (row.wrap !== undefined && typeof row.wrap !== "boolean")
    throw Error("SEQUENCE_PARTICIPANT_WRAP_INVALID");
  return row.wrap === undefined ? sequenceDefaultWrap(config) : row.wrap;
}

/** Prefixes are syntax; a literal prefix in a business label needs an outer one. */
export function sequenceParticipantAlias(
  row: Readonly<Record<string, unknown>>,
  label: string,
  config: unknown,
): string {
  const wrap = sequenceParticipantWrap(row, config);
  const literalPrefix = /^:?(?:no)?wrap:/.test(label.trim());
  const needsPrefix = wrap || sequenceDefaultWrap(config) || literalPrefix;
  return needsPrefix ? `${wrap ? "wrap" : "nowrap"}: ${label}` : label;
}
