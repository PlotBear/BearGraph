type Row = Readonly<Record<string, unknown>>;

/** A + suffix owns a real ACTIVE_START object. It is distinct from an
 * independent activate, and from central 59/60 helpers owned by a message. */
export function validateSequenceActivationOwners(
  rows: readonly Row[],
  issue: (pointer: string, code: string, message: string) => void,
): void {
  if (!rows.some((row) => row.messageId !== undefined)) return;
  let events: readonly Row[];
  try {
    events = sequenceOrderedEvents(rows);
  } catch (e) {
    issue("/objects", "SEQUENCE_ACTIVATION_OWNER_INVALID", String(e));
    return;
  }
  const fragments = rows.filter(
    (row) => row.type === "loop" || row.type === "alt",
  );
  const parent = (row: Row) =>
    row.fragmentId ??
    (row.type === "message"
      ? [...fragments]
          .reverse()
          .find(
            (f) => Array.isArray(f.messageIds) && f.messageIds.includes(row.id),
          )?.id
      : undefined);
  const seen = new Set<unknown>();
  for (const row of rows) {
    if (row.messageId === undefined) continue;
    const index = events.indexOf(row),
      message = events[index - 1];
    if (
      row.type !== "activation" ||
      row.active !== true ||
      typeof row.messageId !== "string" ||
      !row.messageId ||
      message?.type !== "message" ||
      message.id !== row.messageId ||
      message.toId !== row.participantId ||
      parent(message) !== parent(row) ||
      (message.centralConnection !== undefined &&
        message.centralConnection !== "none") ||
      seen.has(row.messageId)
    )
      issue(
        `/objects/${rows.indexOf(row)}/messageId`,
        "SEQUENCE_ACTIVATION_OWNER_INVALID",
        "A + activation must immediately follow its ordinary message, share its receiver and fragment, and uniquely own that suffix.",
      );
    seen.add(row.messageId);
  }
}

/** The same semantic traversal as the sole Mermaid emitter. No parser indices
 * or derived positions are stored in GraphJson. */
export function sequenceOrderedEvents(rows: readonly Row[]): readonly Row[] {
  const fragments = rows.filter((r) => r.type === "loop" || r.type === "alt");
  const parentOf = new Map<unknown, unknown>();
  for (const row of rows) {
    const parent =
      typeof row.fragmentId === "string"
        ? row.fragmentId
        : row.type === "message"
          ? [...fragments]
              .reverse()
              .find(
                (f) =>
                  Array.isArray(f.messageIds) && f.messageIds.includes(row.id),
              )?.id
          : undefined;
    if (parent !== undefined) parentOf.set(row.id, parent);
  }
  const result: Row[] = [],
    seen = new Set<unknown>();
  const visit = (parent?: unknown): void => {
    for (const row of rows) {
      if (
        row.type === "participant" ||
        row.type === "actor" ||
        parentOf.get(row.id) !== parent
      )
        continue;
      if (seen.has(row.id)) throw Error("SEQUENCE_FRAGMENT_CYCLE");
      seen.add(row.id);
      result.push(row);
      if (row.type === "loop" || row.type === "alt") visit(row.id);
    }
  };
  visit();
  if (
    rows.some(
      (r) => r.type !== "participant" && r.type !== "actor" && !seen.has(r.id),
    )
  )
    throw Error("SEQUENCE_FRAGMENT_UNREACHABLE");
  return result;
}

/** Registry, emitter and shared drawing agree on lifecycle ownership. Official
 * maps that the renderer silently ignores are diagnosed rather than discarded. */
export function validateSequenceLifecycle(
  rows: readonly Row[],
  issue: (pointer: string, code: string, message: string) => void,
): void {
  if (
    !rows.some(
      (r) =>
        r.createMessageId !== undefined || r.destroyMessageId !== undefined,
    )
  )
    return;
  const byId = new Map(rows.map((r) => [r.id, r])),
    participants = rows.filter(
      (r) => r.type === "participant" || r.type === "actor",
    );
  const creates = new Map<unknown, Row>(),
    destroys = new Map<unknown, Row>();
  const invalid = (row: Row, field: string, code: string, message: string) =>
    issue(`/objects/${rows.indexOf(row)}/${field}`, code, message);
  for (const row of rows)
    for (const field of ["createMessageId", "destroyMessageId"] as const) {
      if (row[field] === undefined) continue;
      const message = byId.get(row[field]),
        create = field === "createMessageId",
        owners = create ? creates : destroys;
      if (
        !participants.includes(row) ||
        typeof row[field] !== "string" ||
        row[field] === "" ||
        message?.type !== "message"
      ) {
        invalid(
          row,
          field,
          "SEQUENCE_LIFECYCLE_REFERENCE_INVALID",
          "Lifecycle references require a participant/actor and a real message.",
        );
        continue;
      }
      if (
        create
          ? message.toId !== row.id
          : message.fromId !== row.id && message.toId !== row.id
      ) {
        invalid(
          row,
          field,
          "SEQUENCE_LIFECYCLE_ENDPOINT_INVALID",
          create
            ? "Only the receiver can be created."
            : "Only a message endpoint can be destroyed.",
        );
      }
      if (owners.has(message.id))
        invalid(
          row,
          field,
          "SEQUENCE_LIFECYCLE_COLLISION",
          "One message cannot own multiple lifecycle directives of the same kind.",
        );
      owners.set(message.id, row);
    }
  for (const [id, row] of destroys)
    if (creates.has(id))
      invalid(
        row,
        "destroyMessageId",
        "SEQUENCE_LIFECYCLE_COLLISION",
        "The official renderer ignores destruction on a creation message; use a separate message.",
      );
  let events: readonly Row[];
  try {
    events = sequenceOrderedEvents(rows);
  } catch (e) {
    issue("/objects", "SEQUENCE_LIFECYCLE_ORDER_INVALID", String(e));
    return;
  }
  const declared = new Set<unknown>();
  let next = 0;
  const ordinaryPrefix = (): void => {
    while (
      next < participants.length &&
      participants[next]!.createMessageId === undefined
    )
      declared.add(participants[next++]!.id);
  };
  ordinaryPrefix();
  for (const event of events) {
    const created = creates.get(event.id);
    if (created) {
      if (participants[next] !== created)
        invalid(
          created,
          "createMessageId",
          "SEQUENCE_LIFECYCLE_ORDER_INVALID",
          "Creation would change official participant declaration order.",
        );
      else {
        declared.add(created.id);
        next++;
        ordinaryPrefix();
      }
    }
    const refs =
      event.type === "message"
        ? [event.fromId, event.toId]
        : event.type === "activation"
          ? [event.participantId]
          : event.type === "note" && Array.isArray(event.participantIds)
            ? event.participantIds
            : [];
    for (const id of refs)
      if (byId.has(id) && !declared.has(id))
        issue(
          `/objects/${rows.indexOf(event)}`,
          "SEQUENCE_LIFECYCLE_ORDER_INVALID",
          "An event cannot implicitly declare a participant before its create directive.",
        );
  }
  for (const row of participants)
    if (!declared.has(row.id))
      invalid(
        row,
        "createMessageId",
        "SEQUENCE_LIFECYCLE_ORDER_INVALID",
        "Creation message is unreachable in official event order.",
      );
}
