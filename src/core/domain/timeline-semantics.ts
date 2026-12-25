/** Timeline declarations are occurrences; equal raw titles share one queue.
 * This resolver is read-only. It never repairs external aliases or renumbers
 * authored sparse order. Derived groups/paint occurrences are not persisted. */
export type TimelineRow = Readonly<Record<string, unknown>> & {
  readonly id: string;
  readonly type: string;
};

export interface TimelineSemanticIssue {
  readonly pointer: string;
  readonly code: string;
  readonly message: string;
  readonly objectId?: string;
}

export interface TimelineGroup {
  readonly title: string;
  readonly owner: TimelineRow;
  readonly occurrences: readonly TimelineRow[];
  readonly periods: readonly TimelineRow[];
}

export interface TimelineResolution {
  readonly title?: TimelineRow;
  readonly sections: readonly TimelineRow[];
  readonly groups: readonly TimelineGroup[];
  readonly ungroupedPeriods: readonly TimelineRow[];
  readonly eventsByPeriod: ReadonlyMap<string, readonly TimelineRow[]>;
}

/** Code-point tie-break matches native vector ordering, independent of locale. */
export function timelineOrderedRows<T extends TimelineRow>(
  rows: readonly T[],
): T[] {
  return [...rows].sort(
    (a, b) =>
      Number(a.order ?? 0) - Number(b.order ?? 0) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

export function timelineSemanticIssues(
  rows: readonly Readonly<Record<string, unknown>>[],
): readonly TimelineSemanticIssue[] {
  const issues: TimelineSemanticIssue[] = [];
  const byId = new Map<unknown, Readonly<Record<string, unknown>>>();
  let titleSeen = false;
  const fail = (
    index: number,
    field: string,
    code: string,
    message: string,
  ) => {
    const id = rows[index]?.id;
    issues.push({
      pointer: `/objects/${index}${field ? "/" + field : ""}`,
      code,
      message,
      ...(typeof id === "string" ? { objectId: id } : {}),
    });
  };
  for (const [index, row] of rows.entries()) {
    if (typeof row.id !== "string" || row.id.length === 0)
      fail(
        index,
        "id",
        "TIMELINE_OBJECT_ID_INVALID",
        "Timeline objects require a nonempty string ID.",
      );
    else if (byId.has(row.id))
      fail(
        index,
        "id",
        "TIMELINE_OBJECT_ID_DUPLICATE",
        `Timeline object ID "${row.id}" is duplicated.`,
      );
    byId.set(row.id, row);
    if (!["title", "section", "period", "event"].includes(String(row.type))) {
      fail(
        index,
        "type",
        "TIMELINE_OBJECT_TYPE_INVALID",
        "Unknown Timeline object type.",
      );
      continue;
    }
    const field =
      row.type === "title"
        ? "text"
        : row.type === "section"
          ? "title"
          : "label";
    if (typeof row[field] !== "string" || row[field].length === 0)
      fail(
        index,
        field,
        "TIMELINE_TEXT_INVALID",
        "Timeline semantic text must be a nonempty raw string.",
      );
    if (row.type === "title") {
      if (titleSeen)
        fail(
          index,
          "",
          "TIMELINE_TITLE_DUPLICATE",
          "Timeline can contain only one diagram title.",
        );
      titleSeen = true;
    } else if (
      typeof row.order !== "number" ||
      !Number.isInteger(row.order) ||
      row.order < 0
    ) {
      fail(
        index,
        "order",
        "TIMELINE_ORDER_INVALID",
        "Timeline order must be a nonnegative integer.",
      );
    }
  }
  const sections = timelineOrderedRows(
    rows.filter(
      (row) => row.type === "section" && typeof row.id === "string",
    ) as TimelineRow[],
  );
  const owners = new Map<unknown, TimelineRow>();
  for (const section of sections)
    if (!owners.has(section.title)) owners.set(section.title, section);
  for (const [index, row] of rows.entries()) {
    if (row.type === "period" && Object.hasOwn(row, "sectionId")) {
      const owner = byId.get(row.sectionId);
      if (
        typeof row.sectionId !== "string" ||
        row.sectionId.length === 0 ||
        owner?.type !== "section"
      ) {
        fail(
          index,
          "sectionId",
          "TIMELINE_SECTION_REFERENCE_INVALID",
          "A period sectionId must reference an existing section; omit it for the default queue.",
        );
      } else if (owners.get(owner.title)?.id !== row.sectionId) {
        fail(
          index,
          "sectionId",
          "TIMELINE_SECTION_OWNER_NONCANONICAL",
          `Section "${row.sectionId}" is an alias; canonical owner is "${owners.get(owner.title)?.id}".`,
        );
      }
    }
    if (
      row.type === "event" &&
      (typeof row.periodId !== "string" ||
        row.periodId.length === 0 ||
        byId.get(row.periodId)?.type !== "period")
    ) {
      fail(
        index,
        "periodId",
        "TIMELINE_PERIOD_REFERENCE_INVALID",
        "An event must reference an existing period.",
      );
    }
  }
  return issues;
}

export function validateTimelineSemantics(
  rows: readonly Readonly<Record<string, unknown>>[],
  issue: (
    pointer: string,
    code: string,
    message: string,
    identity?: { readonly objectId: string },
  ) => void,
): void {
  for (const item of timelineSemanticIssues(rows))
    issue(
      item.pointer,
      item.code,
      item.message,
      item.objectId === undefined ? undefined : { objectId: item.objectId },
    );
}

export class TimelineSemanticError extends Error {
  readonly issues: readonly TimelineSemanticIssue[];
  constructor(issues: readonly TimelineSemanticIssue[]) {
    super(issues.map((issue) => `${issue.code}: ${issue.message}`).join("; "));
    this.name = "TimelineSemanticError";
    this.issues = issues;
  }
}

export function resolveTimeline(
  rows: readonly Readonly<Record<string, unknown>>[],
): TimelineResolution {
  const issues = timelineSemanticIssues(rows);
  if (issues.length) throw new TimelineSemanticError(issues);
  const typed = rows as readonly TimelineRow[];
  const sections = timelineOrderedRows(
    typed.filter((row) => row.type === "section"),
  );
  const periods = timelineOrderedRows(
    typed.filter((row) => row.type === "period"),
  );
  const events = timelineOrderedRows(
    typed.filter((row) => row.type === "event"),
  );
  const occurrences = new Map<string, TimelineRow[]>();
  for (const section of sections) {
    const title = section.title as string;
    const group = occurrences.get(title) ?? [];
    group.push(section);
    occurrences.set(title, group);
  }
  const periodsByOwner = new Map<string, TimelineRow[]>();
  const ungroupedPeriods: TimelineRow[] = [];
  for (const period of periods) {
    if (period.sectionId === undefined) {
      ungroupedPeriods.push(period);
      continue;
    }
    const owner = period.sectionId as string;
    const queue = periodsByOwner.get(owner) ?? [];
    queue.push(period);
    periodsByOwner.set(owner, queue);
  }
  const eventsByPeriod = new Map<string, TimelineRow[]>();
  for (const event of events) {
    const id = event.periodId as string;
    const queue = eventsByPeriod.get(id) ?? [];
    queue.push(event);
    eventsByPeriod.set(id, queue);
  }
  return {
    title: typed.find((row) => row.type === "title"),
    sections,
    groups: [...occurrences].map(([title, group]) => ({
      title,
      owner: group[0]!,
      occurrences: group,
      periods: periodsByOwner.get(group[0]!.id) ?? [],
    })),
    ungroupedPeriods,
    eventsByPeriod,
  };
}
