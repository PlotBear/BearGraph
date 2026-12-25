export function isEventmodelingDataBlock(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const token = /^\{[\t ]*\r?\n(?:[\S\s]*?\r?\n)?\}(?:\r?\n|(?!\S))/.exec(
    value,
  );
  return token?.[0] === value;
}
