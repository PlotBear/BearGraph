/** Fixed Mermaid 12.2.0 taggedWaveEdgedRectangle.ts and util.ts.
 * Preserve its two independently filled, 50-step sampled contours. Normalize
 * their actual joint bounds to author bounds; the outer translate(0,-h/16)
 * cancels during normalization. This is not automatic label-based sizing.
 */
type Point = [number, number];

function sine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  amplitude: number,
  cycles: number,
): Point[] {
  return Array.from({ length: 51 }, (_, i) => {
    const x = x1 + (i / 50) * (x2 - x1);
    return [
      x,
      y1 +
        (y2 - y1) / 2 +
        amplitude * Math.sin(((2 * Math.PI) / ((x2 - x1) / cycles)) * (x - x1)),
    ];
  });
}

const finalHeight = 1.125,
  x = -0.45,
  y = -finalHeight / 2 - 0.08;

const body: Point[] = [
  [-0.55, finalHeight / 2],
  ...sine(-0.55, finalHeight / 2, 0.55, finalHeight / 2, 1 / 8, 0.8),
  [0.55, -finalHeight / 2],
  [-0.55, -finalHeight / 2],
];

const tag: Point[] = [
  [x + 0.8, (y + 1) * 1.3],
  [x + 1, y + 1 - 0.2],
  [x + 1, (y + 1) * 0.9],
  ...sine(x + 1, (y + 1) * 1.25, x + 0.8, (y + 1) * 1.3, -0.02, 0.5),
];

const all = [...body, ...tag],
  minX = Math.min(...all.map((p) => p[0])),
  minY = Math.min(...all.map((p) => p[1]));

const extentX = Math.max(...all.map((p) => p[0])) - minX,
  extentY = Math.max(...all.map((p) => p[1])) - minY;

export function flowTaggedDocumentGeometry(
  width: number,
  height: number,
): { body: Point[]; tag: Point[] } {
  const fit = (points: Point[]): Point[] =>
    points.map(([x, y]) => [
      ((x - minX) / extentX) * width,
      ((y - minY) / extentY) * height,
    ]);
  return { body: fit(body), tag: fit(tag) };
}

export function flowTaggedDocumentPaths(
  width: number,
  height: number,
  x = 0,
  y = 0,
): { body: string; tag: string } {
  const geometry = flowTaggedDocumentGeometry(width, height);
  const path = (points: Point[]) =>
    "M" + points.map(([px, py]) => x + px + "," + (y + py)).join(" L") + " Z";
  return { body: path(geometry.body), tag: path(geometry.tag) };
}
