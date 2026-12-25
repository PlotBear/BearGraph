import { adjust, red, green, blue } from "khroma";

const terminalThemes: Readonly<
  Record<string, readonly [string, string, number]>
> = {
  default: ["#ECECFF", "#9370DB", 1],
  base: ["#fff4dd", "#eedebb", 1],
  dark: ["#1f2020", "#ccc", 1],
  forest: ["#cde498", "#13540c", 1],
  neutral: ["#eee", "#999", 1],
  neo: ["#ffffff", "#000000", 2],
  "neo-dark": ["#2a2020", "#ccc", 1],
  redux: ["#ffffff", "#28253d", 2],
  "redux-dark": ["#111113", "#ffffff", 2],
  "redux-color": ["#ffffff", "#28253d", 2],
  "redux-dark-color": ["#111113", "#ffffff", 2],
};

function configRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function configColor(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function derivedBorder(primary: string, darkMode: unknown): string {
  const color = adjust(primary, { s: -40, l: darkMode ? 10 : -10 });
  // khroma serializes HSL to 10 decimals. Stabilize half-channel rounding so
  // its conversion agrees with computed CSS rather than truncating 26.4999999999.
  return (
    "#" +
    [red(color), green(color), blue(color)]
      .map((value) =>
        Math.round(value + 1e-7)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

/** Fixed Mermaid 12.2.0 classic terminal CSS paint. Runtime-only, never persisted.
 * Flowchart theme overrides root theme; root themeVariables supply CSS variables.
 * Author paint remains explicit, including transparent fill and zero stroke width.
 */
export function flowTerminalPaint(
  style: { fill?: string; stroke?: string; strokeWidth?: number } = {},
  config?: unknown,
) {
  const root = configRecord(config),
    scoped = configRecord(root.flowchart),
    variables = configRecord(root.themeVariables);
  const requested = scoped.theme ?? root.theme ?? "redux";
  const theme =
    typeof requested === "string" && Object.hasOwn(terminalThemes, requested)
      ? requested
      : "default";
  const [defaultFill, defaultStroke, defaultWidth] = terminalThemes[theme]!;
  const primary = configColor(variables.primaryColor) ?? defaultFill;
  const fill =
    configColor(variables.mainBkg) ??
    (theme === "base" ? primary : defaultFill);
  let stroke = defaultStroke;
  if (theme === "base") {
    stroke =
      configColor(variables.primaryBorderColor) ??
      derivedBorder(primary, variables.darkMode);
  } else if (
    ["default", "dark", "forest", "neutral", "neo-dark"].includes(theme)
  ) {
    stroke = configColor(variables.border1) ?? defaultStroke;
  }
  stroke = configColor(variables.nodeBorder) ?? stroke;
  const width =
    typeof variables.strokeWidth === "number" &&
    Number.isFinite(variables.strokeWidth) &&
    variables.strokeWidth >= 0
      ? variables.strokeWidth
      : defaultWidth;
  return {
    fill: style.fill ?? fill,
    stroke: style.stroke ?? stroke,
    strokeWidth: style.strokeWidth ?? width,
  };
}
