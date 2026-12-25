/** Public resource metadata of pinned Mermaid Flow, distinct from ordinary shapes.
 * These are source references/author settings, never embedded image or SVG bodies.
 */
export const FLOW_RESOURCE_KEYS = Object.freeze([
  "icon",
  "img",
  "form",
  "pos",
  "w",
  "h",
  "constraint",
] as const);

export type FlowResourceMetadata =
  | Readonly<{
      shape: "icon";
      icon: string;
      form?: "square" | "circle" | "rounded";
      pos?: "t" | "b";
      h?: number;
    }>
  | Readonly<{
      shape: "image";
      img: string;
      pos?: "t" | "b";
      w?: number;
      h?: number;
      constraint?: "on" | "off";
    }>;

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

const own = (value: object, key: string) => Object.hasOwn(value, key);

const positive = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

export function flowImageReferenceIsSupported(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    value.length > 8192 ||
    /[\u0000-\u0020\u007f"<>\\]/.test(value)
  )
    return false;
  // Mermaid's source-wide entity preprocessing transforms these into internal
  // sentinels even inside metadata URLs. Refuse that lossy source subset until
  // an explicit resource-URI codec owns it; never persist the sentinels.
  if (
    /#[a-z0-9]+;/i.test(value) ||
    value.includes("ﬂ°") ||
    value.includes("¶ß")
  )
    return false;
  try {
    // Domain compiles with ES2022 only. Read the standard host parser through
    // its minimal local interface without importing Node or a DOM type library.
    const HostURL = (
      globalThis as typeof globalThis & {
        readonly URL?: new (input: string) => {
          readonly protocol: string;
          readonly username: string;
          readonly password: string;
        };
      }
    ).URL;
    if (!HostURL) return false;
    const url = new HostURL(value);
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

/** Returns an error only; it never coerces resource identity, defaults or sizes. */
export function flowResourceMetadataIssue(value: unknown): string | undefined {
  if (!record(value)) return "Flow node data must be an object.";
  const resource = value.shape === "icon" || value.shape === "image";
  if (!resource)
    return FLOW_RESOURCE_KEYS.some((key) => own(value, key))
      ? "Ordinary Flow nodes cannot carry resource metadata."
      : undefined;
  if (typeof value.label !== "string")
    return "Resource label must be a string; empty labels are legal.";
  if (own(value, "pos") && !["t", "b"].includes(String(value.pos)))
    return "Resource label position must be t or b.";
  if (own(value, "h") && !positive(value.h))
    return "Resource height must be a positive finite number.";
  if (value.shape === "icon") {
    if (
      typeof value.icon !== "string" ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*:[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(value.icon)
    )
      return "Icon requires a qualified registered-pack:name reference.";
    if (["img", "w", "constraint"].some((key) => own(value, key)))
      return "Icon metadata cannot contain image-only fields.";
    if (
      own(value, "form") &&
      !["square", "circle", "rounded"].includes(String(value.form))
    )
      return "Icon form must be square, circle or rounded, or omitted.";
    if (typeof value.h === "number" && value.h < 48)
      return "Official icon height must be at least 48.";
  } else {
    if (!flowImageReferenceIsSupported(value.img))
      return "Image requires an HTTP(S) URI reference; inline image bodies are not canonical data.";
    if (["icon", "form"].some((key) => own(value, key)))
      return "Image metadata cannot contain icon-only fields.";
    if (own(value, "w") && !positive(value.w))
      return "Image width must be a positive finite number.";
    if (
      own(value, "constraint") &&
      !["on", "off"].includes(String(value.constraint))
    )
      return "Image constraint must be on or off, or omitted.";
  }
  return undefined;
}

export function readFlowResourceMetadata(
  value: unknown,
): FlowResourceMetadata | undefined {
  const issue = flowResourceMetadataIssue(value);
  if (issue) throw new TypeError("FLOW_RESOURCE_METADATA_INVALID: " + issue);
  if (!record(value) || (value.shape !== "icon" && value.shape !== "image"))
    return undefined;
  const output: Record<string, unknown> = { shape: value.shape };
  for (const key of FLOW_RESOURCE_KEYS)
    if (own(value, key)) output[key] = value[key];
  return Object.freeze(output) as FlowResourceMetadata;
}
