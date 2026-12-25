import { GraphRenderer, type Geometry } from "../renderer/index.js";
import { fail } from "../validator/index.js";
export class SvgExporter {
  static export(input: unknown, geometry?: Geometry) {
    return GraphRenderer.svg(input, geometry);
  }
}
export class PngExporter {
  static async export(input: unknown, geometry?: Geometry): Promise<Blob> {
    if (typeof document === "undefined")
      fail("CANVAS_UNAVAILABLE", "/", "PNG requires a browser");
    const canvas = document.createElement("canvas");
    await GraphRenderer.canvas(canvas, input, geometry);
    return new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(new Error("PNG encoding failed")),
        "image/png",
      ),
    );
  }
}
