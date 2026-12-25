/** Theme declarations for temporary label presentation, never computed paint
 * or persisted GraphJson/T37 fields. The runtime uses pinned pure factories. */
export const FLOW_LABEL_THEMES = Object.freeze([
  "default",
  "base",
  "dark",
  "forest",
  "neutral",
  "neo",
  "neo-dark",
  "redux",
  "redux-dark",
  "redux-color",
  "redux-dark-color",
] as const);

export interface FlowLabelThemeTextPaint {
  readonly theme: (typeof FLOW_LABEL_THEMES)[number];
  readonly variables: Readonly<Record<string, unknown>>;
}

function fail(reason: string): never {
  throw new Error(`FLOW_LABEL_THEME_INK: ${reason}`);
}

const isTheme = (value: unknown): value is FlowLabelThemeTextPaint["theme"] =>
  typeof value === "string" &&
  (FLOW_LABEL_THEMES as readonly string[]).includes(value);

const record = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};

function normalize(value: unknown, depth = 0): unknown {
  if (depth > 12) fail("theme variable depth");
  if (
    value === null ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  )
    return value;
  if (typeof value === "string" && !/[\u0000-\u001f]/.test(value)) return value;
  if (!value || typeof value !== "object") fail("non-data theme variable");
  if (Array.isArray(value)) return value.map((v) => normalize(v, depth + 1));
  if (
    Object.getPrototypeOf(value) !== Object.prototype &&
    Object.getPrototypeOf(value) !== null
  )
    fail("non-data theme variables");
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((k) => {
        if (["__proto__", "constructor", "prototype"].includes(k))
          fail("invalid variable key");
        const d = Object.getOwnPropertyDescriptor(value, k)!;
        if (!d.enumerable || !Object.hasOwn(d, "value"))
          fail("accessor theme variable");
        return [k, normalize(d.value, depth + 1)];
      }),
  );
}

export function parseFlowLabelThemeTextPaint(
  value: string,
): FlowLabelThemeTextPaint | undefined {
  if (value === "") return undefined;
  if (typeof value !== "string" || value.length > 32768)
    fail("invalid context size");
  let p: FlowLabelThemeTextPaint;
  try {
    p = JSON.parse(value);
  } catch {
    return fail("invalid JSON");
  }
  if (
    !p ||
    typeof p !== "object" ||
    Array.isArray(p) ||
    Object.keys(p).length !== 2 ||
    !Object.hasOwn(p, "theme") ||
    !Object.hasOwn(p, "variables") ||
    !isTheme(p.theme) ||
    !p.variables ||
    typeof p.variables !== "object" ||
    Array.isArray(p.variables)
  )
    fail("unsupported theme context");
  const normalized = {
    theme: p.theme,
    variables: normalize(p.variables) as Record<string, unknown>,
  };
  if (JSON.stringify(normalized) !== value) fail("noncanonical context");
  return normalized;
}

export function flowLabelThemeTextPaint(config: unknown): string {
  const root = record(config),
    flow = record(root.flowchart);
  if (flow.theme === "null" || (!isTheme(flow.theme) && root.theme === "null"))
    fail("null theme is not verified");
  // Fixed 12.2.0 config.schema.yaml sets redux-color, not the theme named default.
  const theme = isTheme(flow.theme)
    ? flow.theme
    : isTheme(root.theme)
      ? root.theme
      : "redux-color";
  // Pinned resolveAppearance scopes theme, but not themeVariables.
  const variables = normalize(
    root.themeVariables === undefined ? {} : root.themeVariables,
  );
  const value = JSON.stringify({ theme, variables });
  parseFlowLabelThemeTextPaint(value);
  return value;
}
