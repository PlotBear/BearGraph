import type { PaintFrame, Viewport } from "./index.js";

// The SDK commits snapshots atomically. Keep event handlers and the animation
// loop off the destination canvas, including when a newer load supersedes us.
export async function paintLeafer(
  target: HTMLCanvasElement,
  frame: PaintFrame,
  view: Required<Viewport>,
) {
  // Resolve the optional peer only for direct LeaferJS draws. Static named
  // imports break Vite consumers that only install the Canvas/SVG SDK.
  const { Group, Leafer, Path, Text } = await import("leafer-ui");
  const width = Math.ceil(frame.width), height = Math.ceil(frame.height);
  const buffer = target.ownerDocument.createElement("canvas");
  const root = new Leafer({
    view: buffer, width, height, pixelRatio: 1, fill: frame.background,
    start: false, hittable: false,
  });
  try {
    const group = new Group({ x: view.x, y: view.y, scale: view.zoom });
    root.add(group);
    for (const p of frame.paths) {
      group.add(new Path({
        path: p.d,
        fill: { type: "solid", color: p.fill, opacity: p.fillAlpha },
        stroke: p.width ? { type: "solid", color: p.stroke, opacity: p.strokeAlpha } : undefined,
        strokeWidth: p.width, strokeAlign: "center", dashPattern: p.dash,
      }));
    }
    for (const t of frame.texts) {
      group.add(new Text({
        text: t.text, x: t.x, y: t.y, around: "center", textAlign: "center",
        fontFamily: "system-ui,sans-serif", fontSize: t.size, fill: t.color,
      }));
    }
    root.start();
    root.forceRender(undefined, true);
    target.width = width;
    target.height = height;
    const context = target.getContext("2d");
    if (!context) throw new Error("Canvas 2D required");
    context.drawImage(buffer, 0, 0);
  } finally {
    root.destroy();
  }
}
