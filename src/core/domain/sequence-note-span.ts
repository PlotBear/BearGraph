/** Mermaid notes span one actor or two range endpoints in current actor order.
 * Keep the authored participant list intact; this is a rendering/source projection. */
export function sequenceNoteSpan(
  participantOrder: readonly string[],
  participantIds: readonly string[],
  placement: unknown = "over",
): readonly string[] {
  if (
    !participantIds.length ||
    participantIds.some((id) => !participantOrder.includes(id))
  ) {
    throw Error("SEQUENCE_NOTE_PARTICIPANT_INVALID");
  }
  if (placement !== "over") return [participantIds[0]!];
  const selected = new Set(participantIds);
  const ordered = participantOrder.filter((id) => selected.has(id));
  return ordered.length === 1 ? [ordered[0]!] : [ordered[0]!, ordered.at(-1)!];
}
