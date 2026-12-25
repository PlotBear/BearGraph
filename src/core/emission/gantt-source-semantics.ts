import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat.js";
dayjs.extend(customParseFormat);

type GanttObject = Readonly<Record<string, unknown>>;

function fail(detail: string): never {
  throw new TypeError("GANTT_SOURCE_SEMANTICS_INVALID: " + detail);
}

/** Official grammar token boundary. Never silently flatten labels or rewrite IDs. */
export function ganttSourceText(
  value: unknown,
  kind: "task" | "section" | "title" | "exclude",
): string {
  if (
    typeof value !== "string" ||
    /[\r\n\u0000]/.test(value) ||
    value.trim() !== value ||
    (!value && kind !== "section")
  )
    return fail("Invalid " + kind + " text.");
  if (
    (kind === "task" && value.includes(":")) ||
    (kind === "exclude" && /[;#]/.test(value))
  )
    return fail("Unsupported " + kind + " token boundary.");
  return value;
}

/** Use the configured calendar tokens for whole UTC calendar dates. Actual
 * intraday/offset instants remain complete ISO input; the pinned official
 * getStartDate explicitly accepts native Date fallback after strict parsing. */
export function ganttSourceDate(value: unknown, pattern: string): string {
  if (typeof value !== "string")
    return fail("Date must be an explicit ISO date or zoned instant.");
  const match =
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2}))?$/.exec(
      value,
    );
  const time = Date.parse(value);
  if (
    !match ||
    !Number.isFinite(time) ||
    new Date(Date.parse(value.slice(0, 10) + "T00:00:00.000Z"))
      .toISOString()
      .slice(0, 10) !== value.slice(0, 10) ||
    Number(match[4] ?? 0) >= 24 ||
    Number(match[5] ?? 0) >= 60 ||
    Number(match[6] ?? 0) >= 60
  )
    return fail("Invalid ISO business date.");
  if (pattern === "x" || pattern === "X") return String(time);
  const dateOnly =
    match[4] === undefined ||
    /^\d{4}-\d{2}-\d{2}T00:00:00(?:\.0{1,3})?Z$/.test(value);
  if (!dateOnly) return value;
  const tokens: Readonly<Record<string, string>> = {
    YYYY: match[1]!,
    YY: match[1]!.slice(-2),
    MM: match[2]!,
    M: String(Number(match[2])),
    DD: match[3]!,
    D: String(Number(match[3])),
  };
  // Formats outside the ordinary calendar subset still accept this complete
  // ISO instant via the official fallback; do not guess their token meaning.
  if (/[A-Za-z]/.test(pattern.replace(/YYYY|YY|MM|DD|M|D/g, "")))
    return new Date(time).toISOString();
  return pattern.replace(/YYYY|YY|MM|DD|M|D/g, (token) => tokens[token]!);
}

export function ganttSourceFixedEnd(
  value: unknown,
  pattern: string,
  inclusive: boolean,
): string {
  const calendar = ganttSourceDate(value, pattern);
  const instant = Date.parse(String(value));
  const calendarValue = /^\d{4}-\d{2}-\d{2}(?:T00:00:00(?:\.0{1,3})?Z)?$/.test(
    String(value),
  );
  const calendarPattern = !/[A-Za-z]/.test(
    pattern.replace(/YYYY|YY|MM|DD|M|D/g, ""),
  );
  if (calendarValue && calendarPattern) {
    return inclusive
      ? ganttSourceDate(new Date(instant - 86_400_000).toISOString(), pattern)
      : calendar;
  }
  const end = dayjs(instant);
  const token = (inclusive ? end.subtract(1, "day") : end).format(pattern);
  const parsed = dayjs(token, pattern, true);
  if (
    !parsed.isValid() ||
    (inclusive ? parsed.add(1, "day") : parsed).valueOf() !== instant
  ) {
    return fail("Fixed end does not match dateFormat at its full precision.");
  }
  return token;
}

/** Mermaid accepts one number/unit. Preserve pure calendar units; normalize
 * complete compound fixed durations to milliseconds instead of taking only
 * the first matching unit. Mixed calendar durations have no exact one-token
 * equivalent and fail closed rather than becoming an invented day count. */
export function ganttSourceDuration(value: unknown): string {
  if (typeof value !== "string") return fail("Missing ISO duration.");
  const pure = /^(?:P(\d+(?:\.\d+)?)([YMWD])|PT(\d+(?:\.\d+)?)([HMS]))$/.exec(
    value,
  );
  if (pure) {
    const unit = pure[2] ?? pure[4]!,
      amount = pure[1] ?? pure[3]!;
    const number = Number(amount);
    const fixedMilliseconds = pure[4]
      ? number * (unit === "H" ? 3600000 : unit === "M" ? 60000 : 1000)
      : undefined;
    if (
      !Number.isFinite(number) ||
      (fixedMilliseconds !== undefined &&
        !Number.isSafeInteger(fixedMilliseconds))
    )
      return fail("Duration exceeds millisecond precision.");
    return (
      amount +
      (
        {
          Y: "y",
          M: pure[2] ? "M" : "m",
          W: "w",
          D: "d",
          H: "h",
          S: "s",
        } as const
      )[unit as "Y" | "M" | "W" | "D" | "H" | "S"]
    );
  }
  const fixed =
    /^P(?=\d|T\d)(?:(\d+(?:\.\d+)?)W)?(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(
      value,
    );
  if (!fixed || value.endsWith("T"))
    return fail("Duration cannot be represented by one official token.");
  const milliseconds =
    Number(fixed[1] ?? 0) * 604800000 +
    Number(fixed[2] ?? 0) * 86400000 +
    Number(fixed[3] ?? 0) * 3600000 +
    Number(fixed[4] ?? 0) * 60000 +
    Number(fixed[5] ?? 0) * 1000;
  if (!Number.isSafeInteger(milliseconds) || milliseconds < 0)
    return fail("Duration exceeds millisecond precision.");
  return String(milliseconds) + "ms";
}

/** Include the complete standalone relation set as well as its optional task
 * mirror, preserving first declaration order and deduplicating only the mirror. */
export function ganttTaskDependencies(
  objects: readonly GanttObject[],
): ReadonlyMap<string, readonly string[]> {
  const items = objects.filter(
    (row) => row.type === "task" || row.type === "milestone",
  );
  const result = new Map<string, string[]>(
    items.map((row) => [String(row.id), []]),
  );
  const link = (id: unknown, predecessor: unknown): void => {
    if (
      typeof id !== "string" ||
      typeof predecessor !== "string" ||
      !result.has(id) ||
      !result.has(predecessor)
    )
      return fail("Dangling dependency.");
    const values = result.get(id)!;
    if (!values.includes(predecessor)) values.push(predecessor);
  };
  for (const row of items)
    if (row.dependsOnTaskId !== undefined) link(row.id, row.dependsOnTaskId);
  const dependencies = objects
    .filter((row) => row.type === "dependency")
    .slice()
    .sort((a, b) => Number(a.order) - Number(b.order));
  for (const row of dependencies) link(row.taskId, row.dependsOnTaskId);
  const remaining = new Map(
    [...result].map(([id, dependencies]) => [id, dependencies.length]),
  );
  const ready = [...remaining]
    .filter(([, count]) => count === 0)
    .map(([id]) => id);
  for (let index = 0; index < ready.length; index++)
    for (const [id, dependencies] of result)
      if (dependencies.includes(ready[index]!)) {
        const next = remaining.get(id)! - 1;
        remaining.set(id, next);
        if (next === 0) ready.push(id);
      }
  if (ready.length !== result.size) return fail("Cyclic dependency.");
  return result;
}
