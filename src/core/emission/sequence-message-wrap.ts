import { sequenceDefaultWrap } from "./sequence-participant-wrap.js";

/** Missing historical values inherit configuration; new imports preserve the parser's boolean. */
export function sequenceMessageWrap(
  row: Readonly<Record<string, unknown>>,
  config: unknown,
): boolean {
  if (row.wrap !== undefined && typeof row.wrap !== "boolean")
    throw Error("SEQUENCE_MESSAGE_WRAP_INVALID");
  return row.wrap === undefined ? sequenceDefaultWrap(config) : row.wrap;
}

export function sequenceMessageText(
  row: Readonly<Record<string, unknown>>,
  text: string,
  config: unknown,
): string {
  const wrap = sequenceMessageWrap(row, config);
  const literalPrefix = /^:?(?:no)?wrap:/.test(text.trim());
  return wrap || sequenceDefaultWrap(config) || literalPrefix
    ? `${wrap ? "wrap" : "nowrap"}: ${text}`
    : text;
}
