import {
  getDiagramTheme,
  DEFAULT_DIAGRAM_THEME,
  type DiagramTheme,
} from "../core/domain/diagram-themes.js";
import { fail } from "../validator/index.js";
import type { Graph } from "../spec/index.js";
export function palette(graph: Graph) {
  const ref = graph.metadata.diagramTheme as
    { id: string; fillOpacity?: number } | undefined;
  const theme = ref
    ? (getDiagramTheme(ref.id) ??
      fail("UNKNOWN_THEME", "/metadata/diagramTheme/id", ref.id))
    : DEFAULT_DIAGRAM_THEME;
  return { theme, opacity: ref?.fillOpacity ?? 1 };
}
export function paintToken(
  value: string,
  theme: DiagramTheme,
  opacity: number,
) {
  if (!value.startsWith("@")) return value;
  const match = /^@(neutral|[0-7])\.([a-z]+)(?:\/(0(?:\.\d+)?|1))?$/.exec(
    value,
  );
  if (!match) fail("INVALID_SCENE", "/scene", "Unknown paint token");
  const [, index, key, alpha] = match;
  const slot =
    index === "neutral" ? theme.neutral : theme.colors[Number(index)];
  if (!Object.hasOwn(slot, key))
    fail("INVALID_SCENE", "/scene", "Unknown palette slot");
  const hex = Reflect.get(slot, key) as string;
  const strength = Number(alpha ?? 1) * (key === "fill" ? opacity : 1);
  if (strength === 1) return hex;
  return (
    "rgba(" +
    [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ") +
    ", " +
    strength +
    ")"
  );
}
