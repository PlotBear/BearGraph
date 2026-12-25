type TimelineTextKind = "title" | "section" | "period" | "event";

/** Encoding boundary for the fixed 12.2.0 lexer/preprocessor, not a second
 * emitter or a lossy escaping layer. Quotation/entity syntax is not a generic
 * Timeline string escape. Always preserve raw payload or fail explicitly. */
export function timelineSourceText(
  value: unknown,
  kind: TimelineTextKind,
  objectId: string,
): string {
  const fail = (): never => {
    throw new Error(
      `TIMELINE_TEXT_UNREPRESENTABLE: ${kind} "${objectId}" cannot be emitted without changing its raw text.`,
    );
  };
  if (typeof value !== "string" || value.length === 0 || /[\r\n]/.test(value))
    return fail();
  // cleanupText and encodeEntities execute before the official Timeline lexer.
  if (
    /#\w+;/.test(value) ||
    /%%\{\s*\w+/.test(value) ||
    /(?:style|classDef).*:\S*#.*;/.test(value)
  )
    return fail();
  const cleaned = value.replace(
    /<(\w+)([^>]*)>/g,
    (_match, tag: string, attributes: string) =>
      `<${tag}${attributes.replace(/="([^"]*)"/g, "='$1'")}>`,
  );
  if (cleaned !== value) return fail();
  if (kind === "section" && /:/.test(value)) return fail();
  if (kind === "period") {
    if (
      /^[\s]|[#:]|^(?:%(?!\{)|[^}]%%|timeline\b|title\s[^\n]+|accTitle\s*:\s*|accDescr\s*[:{]|section\s[^:\n]+)/i.test(
        value,
      )
    )
      return fail();
  }
  if (kind === "event" && /:\s|:$/.test(value)) return fail();
  return value;
}
