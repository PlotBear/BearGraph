/** Only structural braces outside strings/arguments delimit our supported subset.
 * This is a projection scanner, never a substitute for the official parser. */
export function zenUmlStatements(
  source: string,
): Array<{ text: string; line: number }> {
  const result: Array<{ text: string; line: number }> = [];
  let text = "",
    quote = "",
    escape = false,
    depth = 0,
    line = 1,
    start = 1,
    message = false;
  const flush = () => {
    if (text.trim()) result.push({ text: text.trim(), line: start });
    text = "";
    start = line;
    message = false;
  };
  for (const char of source.replace(/\r\n?/g, "\n")) {
    if (!text.trim()) start = line;
    if (message) {
      if (char === "\n") flush();
      else text += char;
    } else if (quote) {
      text += char;
      if (escape) escape = false;
      else if (char === "\\") escape = true;
      else if (char === quote) quote = "";
    } else if (char === '"' || char === "'") {
      quote = char;
      text += char;
    } else if (
      char === ":" &&
      /^[\p{L}_][\p{L}\p{N}_-]*?\s*(?:-->|->)\s*[\p{L}_][\p{L}\p{N}_-]*\s*$/u.test(
        text.trim(),
      )
    ) {
      text += char;
      message = true;
    } else if (char === "(") {
      depth++;
      text += char;
    } else if (char === ")") {
      depth--;
      text += char;
    } else if (depth === 0 && char === "{") {
      text += char;
      flush();
    } else if (depth === 0 && char === "}") {
      flush();
      text = "}";
      flush();
    } else if (char === "\n" && depth === 0) flush();
    else text += char;
    if (char === "\n") line++;
  }
  flush();
  return result;
}

export function parseZenUmlCall(
  text: string,
): { from?: string; to: string; label: string; block: boolean } | undefined {
  if (text.includes("-->")) return undefined;
  const match =
    /^(?:([\p{L}_][\p{L}\p{N}_-]*)\s*->\s*)?([\p{L}_][\p{L}\p{N}_-]*)\.([\p{L}_][\p{L}\p{N}_-]*)(.*)$/u.exec(
      text,
    );
  if (!match) return undefined;
  const block = /\{\s*$/.test(match[4]!);
  const args = (block ? match[4]!.replace(/\{\s*$/, "") : match[4]!).trim();
  if (args !== "" && !(args.startsWith("(") && args.endsWith(")")))
    return undefined;
  let depth = 0,
    quote = "",
    escape = false;
  for (let index = 0; index < args.length; index++) {
    const char = args[index]!;
    if (quote) {
      if (escape) escape = false;
      else if (char === "\\") escape = true;
      else if (char === quote) quote = "";
    } else if (char === '"' || char === "'") quote = char;
    else if (char === "(") depth++;
    else if (
      char === ")" &&
      (--depth < 0 || (depth === 0 && index !== args.length - 1))
    )
      return undefined;
  }
  if (quote || depth !== 0) return undefined;
  return {
    ...(match[1] ? { from: match[1] } : {}),
    to: match[2]!,
    label: match[3]! + args,
    block,
  };
}
