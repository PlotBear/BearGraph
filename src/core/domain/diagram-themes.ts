/** Product diagram colours, independent of the application UI theme. */
export type DiagramThemeId =
  | "paper"
  | "lavender"
  | "ocean"
  | "forest"
  | "plum"
  | "clay"
  | "graphite"
  | "macaron"
  | "cartoon"
  | `custom:${string}`;

export interface DiagramColorSlot {
  readonly color: string;
  readonly fill: string;
  readonly stroke: string;
  readonly text: string;
}

export interface DiagramTheme {
  readonly id: DiagramThemeId;
  readonly name: string;
  readonly nameEn: string;
  readonly fillOpacity?: number;
  readonly primary: DiagramColorSlot;
  readonly colors: readonly DiagramColorSlot[];
  readonly neutral: {
    readonly background: string;
    readonly text: string;
    readonly muted: string;
    readonly line: string;
    readonly grid: string;
  };
  readonly semantic: {
    readonly success: string;
    readonly warning: string;
    readonly danger: string;
  };
}

type SlotSource = readonly [color: string, fill: string, stroke?: string];

function theme(
  id: DiagramThemeId,
  name: string,
  nameEn: string,
  sources: readonly SlotSource[],
  neutral: DiagramTheme["neutral"],
): DiagramTheme {
  const colors = Object.freeze(
    sources.map(([color, fill, stroke = color]) =>
      Object.freeze({ color, fill, stroke, text: neutral.text }),
    ),
  );
  return Object.freeze({
    id,
    name,
    nameEn,
    primary: colors[0]!,
    colors,
    neutral: Object.freeze(neutral),
    semantic: Object.freeze({
      success: "#347453",
      warning: "#98631D",
      danger: "#AF4651",
    }),
  });
}

export const DEFAULT_DIAGRAM_THEME_ID: DiagramThemeId = "paper";

export const DIAGRAM_THEMES: readonly DiagramTheme[] = Object.freeze([
  theme(
    "paper",
    "素白",
    "Paper",
    [
      ["#595959", "#FFFFFF", "#909090"],
      ["#3E6B4C", "#F2F6F3"],
      ["#746487", "#F6F3F8"],
      ["#876A45", "#FAF6EF"],
      ["#925965", "#FAF3F5"],
      ["#637944", "#F6F7EF"],
      ["#426591", "#F3F5F9"],
      ["#4B7377", "#F1F7F7"],
    ],
    {
      background: "#FFFFFF",
      text: "#2D2D30",
      muted: "#727277",
      line: "#595959",
      grid: "#EAEAEA",
    },
  ),
  theme(
    "lavender",
    "浅紫",
    "Lavender",
    [
      ["#746487", "#F7F5FA", "#84749C"],
      ["#527377", "#F1F7F7"],
      ["#8B684E", "#FAF5EF"],
      ["#577136", "#F4F7F0"],
      ["#9A5D73", "#FAF3F7"],
      ["#446C9E", "#F3F5FA"],
      ["#847421", "#F9F7EF"],
      ["#167F67", "#F1F8F5"],
    ],
    {
      background: "#FFFFFF",
      text: "#302D35",
      muted: "#79727F",
      line: "#635B70",
      grid: "#EEEBF2",
    },
  ),
  theme(
    "ocean",
    "海蓝",
    "Ocean",
    [
      ["#286B96", "#EAF3FA"],
      ["#34765F", "#ECF5F0"],
      ["#80578D", "#F3EDF6"],
      ["#98652F", "#FAF1E5"],
      ["#A04760", "#FAEDF1"],
      ["#6D7132", "#F4F5E7"],
      ["#555BA5", "#EDF0FA"],
      ["#4F7985", "#E9F5F5"],
    ],
    {
      background: "#FFFFFF",
      text: "#243444",
      muted: "#627386",
      line: "#4F6579",
      grid: "#DCE6EE",
    },
  ),
  theme(
    "forest",
    "林绿",
    "Forest",
    [
      ["#326D50", "#EAF4ED"],
      ["#3A7290", "#EAF2F7"],
      ["#906A31", "#F8F2E6"],
      ["#7B5A88", "#F2EDF5"],
      ["#A14E4A", "#FAEEEC"],
      ["#5D7633", "#F0F5E8"],
      ["#4C5C97", "#EDF0F8"],
      ["#7B5B5E", "#F6EDF2"],
    ],
    {
      background: "#FFFFFF",
      text: "#28392F",
      muted: "#65776C",
      line: "#536F60",
      grid: "#DDE7DF",
    },
  ),
  theme(
    "plum",
    "梅紫",
    "Plum",
    [
      ["#79518C", "#F2EBF7"],
      ["#34788A", "#EAF4F7"],
      ["#9B573D", "#FAEFE8"],
      ["#517941", "#EEF5E9"],
      ["#A34872", "#FAEDF4"],
      ["#4D64A1", "#EDF0FA"],
      ["#8B702F", "#F8F4E6"],
      ["#0D7461", "#EAF5F1"],
    ],
    {
      background: "#FFFFFF",
      text: "#382D40",
      muted: "#78697F",
      line: "#705D7B",
      grid: "#E7DEEC",
    },
  ),
  theme(
    "clay",
    "陶土",
    "Clay",
    [
      ["#99573D", "#FAEEE8"],
      ["#386E83", "#EAF3F6"],
      ["#63763A", "#F1F5E9"],
      ["#825886", "#F4EDF6"],
      ["#A0485F", "#FAEDF0"],
      ["#8F6E2E", "#F8F3E5"],
      ["#387D6B", "#EAF4F0"],
      ["#57649F", "#EEF0F8"],
    ],
    {
      background: "#FFFFFF",
      text: "#403229",
      muted: "#827064",
      line: "#78604F",
      grid: "#ECE1D9",
    },
  ),
  theme(
    "graphite",
    "石墨",
    "Graphite",
    [
      ["#536478", "#EEF1F5"],
      ["#35766A", "#EAF4F1"],
      ["#825C83", "#F4EEF5"],
      ["#966632", "#F9F2E7"],
      ["#A04B5D", "#F9EDF0"],
      ["#60783A", "#F0F4E9"],
      ["#4867A5", "#EDF1F9"],
      ["#317D97", "#EAF4F7"],
    ],
    {
      background: "#FFFFFF",
      text: "#2F3742",
      muted: "#6D7785",
      line: "#5C6B7D",
      grid: "#E0E5EB",
    },
  ),
  theme(
    "macaron",
    "马卡龙",
    "Macaron",
    [
      ["#A03D66", "#FCE0EC"],
      ["#236D60", "#D9F3E8"],
      ["#6749A2", "#EDE2FD"],
      ["#885407", "#FFF0C4"],
      ["#2C6397", "#DCEBFF"],
      ["#A14832", "#FFE3D6"],
      ["#4F6D32", "#E8F3D7"],
      ["#3C7687", "#D8F3F7"],
    ],
    {
      background: "#FFFFFF",
      text: "#32283A",
      muted: "#66596F",
      line: "#66546F",
      grid: "#EEE5F1",
    },
  ),
  theme(
    "cartoon",
    "卡通",
    "Cartoon",
    [
      ["#BA343F", "#FFB9BA"],
      ["#205EB8", "#B9D7FF"],
      ["#28753F", "#ADF0BC"],
      ["#875300", "#FFE281"],
      ["#7440B5", "#DEC4FF"],
      ["#A6430E", "#FFC593"],
      ["#006D76", "#99EAEF"],
      ["#A82E78", "#FFC0E6"],
    ],
    {
      background: "#FFFFFF",
      text: "#25243A",
      muted: "#555771",
      line: "#353653",
      grid: "#E5E8F2",
    },
  ),
]);

/** A custom reference travels with the document, independently of the local preset list. */
export function customDiagramThemeId(
  name: string,
  color: string,
  series?: readonly string[],
): DiagramThemeId | undefined {
  const label = Array.from(name.trim()).slice(0, 20).join("");
  if (!label || !/^#[\da-f]{6}$/i.test(color)) return undefined;
  if (
    series &&
    (series.length !== 7 ||
      series.some((value) => !/^#[\da-f]{6}$/i.test(value)))
  )
    return undefined;
  const palette = series
    ? `:${series.map((value) => value.slice(1).toLowerCase()).join("")}`
    : "";
  try {
    return `custom:${color.slice(1).toLowerCase()}:${encodeURIComponent(label)}${palette}`;
  } catch {
    return undefined;
  }
}

function mixColor(color: string, target: number, amount: number): string {
  return (
    "#" +
    [1, 3, 5]
      .map((index) =>
        Math.round(
          parseInt(color.slice(index, index + 2), 16) * (1 - amount) +
            target * amount,
        )
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
      .toUpperCase()
  );
}

function relativeLuminance(color: string): number {
  return [1, 3, 5]
    .map((index) => parseInt(color.slice(index, index + 2), 16) / 255)
    .map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4))
    .reduce(
      (sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index]!,
      0,
    );
}

const customThemes = new Map<string, DiagramTheme>();

function customDiagramTheme(id: string): DiagramTheme | undefined {
  const match = /^custom:([\da-f]{6}):([^:]{1,240})(?::([\da-f]{42}))?$/.exec(
    id,
  );
  if (!match) return undefined;
  const cached = customThemes.get(id);
  if (cached) return cached;
  let name: string;
  try {
    name = decodeURIComponent(match[2]!);
  } catch {
    return undefined;
  }
  const seed = `#${match[1]}`;
  const series = match[3]?.match(/.{6}/g)?.map((value) => `#${value}`);
  const canonicalId = customDiagramThemeId(name, seed, series);
  if (canonicalId !== id || !canonicalId) return undefined;
  let ink = seed.toUpperCase();
  for (let step = 0.05; relativeLuminance(ink) > 0.175; step += 0.05)
    ink = mixColor(seed, 0, step);
  const base = DIAGRAM_THEMES[0]!;
  const rgb = (color: string) =>
    [1, 3, 5].map((index) => parseInt(color.slice(index, index + 2), 16));
  const channels = rgb(ink);
  const distance = (color: string) =>
    Math.hypot(...rgb(color).map((channel, i) => channel - channels[i]!));
  const other = [...base.colors]
    .sort((a, b) => distance(b.color) - distance(a.color))
    .slice(0, 7);
  const sources: readonly SlotSource[] = series
    ? [seed, ...series].map((color) => [
        color.toUpperCase(),
        mixColor(color, 255, 0.85),
      ])
    : [
        [ink, mixColor(seed, 255, 0.87)],
        ...other.map((slot) => [slot.color, slot.fill, slot.stroke] as const),
      ];
  const result = theme(canonicalId, name, name, sources, base.neutral);
  if (customThemes.size >= 24)
    customThemes.delete(customThemes.keys().next().value!);
  customThemes.set(id, result);
  return result;
}

/** Strict identity lookup, also used to validate explicit theme changes. */
export function getDiagramTheme(id: unknown): DiagramTheme | undefined {
  return typeof id === "string"
    ? (DIAGRAM_THEMES.find((item) => item.id === id) ?? customDiagramTheme(id))
    : undefined;
}

export const DEFAULT_DIAGRAM_THEME: DiagramTheme = getDiagramTheme(
  DEFAULT_DIAGRAM_THEME_ID,
)!;

export function readDiagramFillOpacity(
  value: unknown,
  family?: string,
): number {
  return typeof value === "number" && value >= 0 && value <= 1
    ? value
    : family === "pie" || family === "xychart"
      ? 0.24
      : 1;
}

/** Apply the document strength to a six-digit catalog colour used as area fill. */
export function diagramThemeAreaFill(
  theme: DiagramTheme,
  color: string,
): string {
  return theme.fillOpacity === undefined
    ? color
    : color +
        Math.round(theme.fillOpacity * 255)
          .toString(16)
          .padStart(2, "0")
          .toUpperCase();
}

// Keep only the last edited strength per catalog theme, including fractional imports.
const resolvedFills = new WeakMap<DiagramTheme, DiagramTheme>();

/** Resolve appearance without rewriting absent or future document identities. */
export function resolveDiagramTheme(
  ref?: {
    readonly id: string;
    readonly version: number;
    readonly fillOpacity?: number;
  } | null,
): DiagramTheme {
  const base =
    (ref?.version === 1 ? getDiagramTheme(ref.id) : undefined) ??
    DEFAULT_DIAGRAM_THEME;
  const fillOpacity = readDiagramFillOpacity(
    ref?.version === 1 ? ref.fillOpacity : undefined,
  );
  if (fillOpacity === 1) return base;
  const cached = resolvedFills.get(base);
  if (cached?.fillOpacity === fillOpacity) return cached;
  const palette = { ...base, fillOpacity };
  const colors = Object.freeze(
    base.colors.map((slot) =>
      Object.freeze({
        ...slot,
        fill: diagramThemeAreaFill(palette, slot.fill),
      }),
    ),
  );
  const resolved = Object.freeze({ ...palette, primary: colors[0]!, colors });
  resolvedFills.set(base, resolved);
  return resolved;
}
