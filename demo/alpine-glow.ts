import type { Graph } from "@plotbear-labs/beargraph";

const columns = 160, rows = 72, pitch = 12;
const horizon = 46, sun = 100;

// Fixed coordinates make every run draw the same scene. Each cell is its
// own document component, not a pixel copied from a background image.
function ridge(heights: number[], x: number) {
  const i = Math.floor(x / 10);
  return heights[i] + (heights[i + 1] - heights[i]) * (x / 10 - i);
}

const peaks = [28, 23, 26, 16, 24, 12, 22, 19, 29, 35, 32, 30, 21, 27, 17, 23, 19];
const hills = [25, 27, 31, 26, 30, 33, 32, 37, 36, 40, 38, 36, 33, 32, 29, 32, 27];
const shore = [30, 33, 36, 35, 39, 41, 40, 42, 44, 45, 45, 43, 42, 39, 38, 36, 34];
const sky = ["#355381", "#506993", "#817da1", "#ac8ca7", "#db97a0",
  "#fbab92", "#ffc38b", "#ffd898", "#ffe5ad"];
const water = ["#efa491", "#d88ea0", "#a780a5", "#777aa1", "#516995", "#345478", "#23435e"];

function tile(x: number, y: number) {
  const noise = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  const grain = noise - Math.floor(noise);
  const edge = Math.min(x, columns - 1 - x);
  const dx = Math.abs(x - sun);
  const ripple = Math.sin(x / 4 + y * 29) + grain;
  const pine = "#0c2936";
  if (y > 47 + edge * 0.42 + 2 * Math.sin(x / 5)) return pine;
  if (edge < 50) {
    const tips = x > sun ? [23, 17, 31, 41, 36, 53] : [15, 27, 34, 29, 42, 48];
    for (const [i, tip] of tips.entries()) {
      const h = y - tip;
      const width = Math.min(7, Math.floor(h / 5)) + (h % 5) * 0.55 - 1;
      if (h >= 0 && Math.abs(edge - i * 8 - 4) <= Math.max(0, width)) return pine;
    }
  }
  if (y >= horizon) {
    const depth = y - horizon;
    if (edge < 42 - depth * 3 + ripple * 3) return "#205071";
    if (dx < 3 + depth * 0.32 + ripple * 4 && grain > depth / 36)
      return depth < 10 ? "#fff2b8" : "#ffbb80";
    return water[Math.max(0, Math.min(6, Math.floor((depth + ripple * 2) / 4)))];
  }
  if (y >= ridge(shore, x) + grain) return "#205071";
  if (y >= ridge(hills, x) + grain) return "#55648a";
  const altitude = ridge(peaks, x) + grain;
  if (y >= altitude) {
    const lit = (ridge(peaks, x + 1) > ridge(peaks, x)) === (x < sun);
    if (y < 23 && y - altitude < (24 - altitude) * 0.4 + grain * 2)
      return lit ? "#ffe1bb" : "#ceb8c8";
    return lit ? "#ba8197" : "#856f95";
  }
  if (Math.hypot(dx, y - 24) <= 9) return "#fff5c6";
  if (y < 10 && grain > 0.991) return "#ffeabe";
  const band = Math.floor((y + grain + 2 * Math.cos(x / 23)) / 4);
  return sky[Math.min(8, Math.max(0, band))];
}

export function alpineGlow(): Graph {
  return {
    format: "beargraph", schemaVersion: 1, id: "alpine-glow",
    page: { width: columns * pitch, height: rows * pitch, background: "#132e40" },
    metadata: { diagramType: "flowchart" },
    libraries: { basic: { package: "basic", version: "1" } },
    theme: { tokens: {}, text: { fontSizePt: 12 } },
    components: Array.from({ length: columns * rows }, (_, order) => {
      const x = order % columns, y = Math.floor(order / columns);
      return {
        id: "tile-" + order, version: 1, libraryRef: "basic",
        semanticFamily: "flowchart", kind: "flowchart.node", semanticKind: "node",
        placement: { parentId: null, order, mode: "free" },
        bounds: { x: x * pitch, y: y * pitch, width: pitch - 0.25, height: pitch - 0.25 },
        style: { fill: tile(x, y), strokeWidth: 0 },
        layout: {}, data: {}, ports: [],
      };
    }),
    connections: [], assets: [],
  };
}
