export interface PacketSourceField {
  readonly start: number;
  readonly end: number;
  readonly label: string;
}

export interface PacketFragment extends PacketSourceField {
  readonly fieldOrdinal: number;
  readonly row: number;
  readonly column: number;
}

const fail = (message: string): never => {
  throw new TypeError("MERMAID_PACKET_SOURCE_UNREPRESENTABLE: " + message);
};

/** Bounded ordinary text; never transform source business text into HTML or
 * Mermaid entity escapes. Unsupported source must fail rather than change it. */
export function packetSourceText(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    /[\r\n"#<>\u0000-\u001f]/.test(value)
  )
    return fail("single-line ordinary text required");
  return value;
}

export function packetBitsPerRow(config: unknown): number {
  const row =
    config && typeof config === "object" && !Array.isArray(config)
      ? (config as Record<string, unknown>)
      : {};
  const n = row.bitsPerRow ?? 32;
  if (typeof n !== "number" || !Number.isSafeInteger(n) || n <= 0)
    return fail("positive safe official bitsPerRow required");
  return n;
}

/** Ephemeral fragment identity derives from the original declaration ordinal.
 * The official DB is checked independently below; no layout geometry is made. */
export function packetDisplayFragments(
  fields: readonly PacketSourceField[],
  bitsPerRow: number,
): readonly (readonly PacketFragment[])[] {
  packetBitsPerRow({ bitsPerRow });
  const rows: PacketFragment[][] = [];
  for (const [fieldOrdinal, field] of fields.entries()) {
    let start = field.start;
    while (start <= field.end) {
      const row = Math.floor(start / bitsPerRow),
        end = Math.min(field.end, (row + 1) * bitsPerRow - 1);
      if (row >= 10000)
        return fail("pinned official packet row limit exceeded");
      const list = rows[row] ?? (rows[row] = []);
      list.push(
        Object.freeze({
          start,
          end,
          label: field.label,
          fieldOrdinal,
          row,
          column: list.length,
        }),
      );
      start = end + 1;
    }
  }
  return Object.freeze(rows.map((row) => Object.freeze(row)));
}
