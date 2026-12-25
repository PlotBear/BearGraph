import {
  type FlowDetailRectanglePart,
  type FlowDetailRectangleCommand,
} from "./flow-detail-rectangle-geometry.js";

/** Internal, target-local paint plan. No canonical field, label, port, theme,
 * font, seed or random stream is introduced here. Deliberately not re-exported
 * by the package barrel until its consumers are independently accepted.
 *
 * Authority: Mermaid 12.2.0/c9b12739 and RoughJS 4.6.6. Classic and Neo both
 * force roughness=0/fillStyle=solid in the three RoughJS handlers. RoughJS
 * still starts TWO independent M/C subpaths per source edge. At roughness=0,
 * both cubic controls lie on that edge, strictly between its endpoints, so
 * M/L preserves its exact geometric support and butt-cap topology. It is not
 * the original random-dependent cubic byte stream or handDrawn certification.
 *
 * Layers describe RoughSVG's presentation attributes BEFORE Mermaid's
 * nodeStyles CSS overrides. Consumers must retain existing style precedence:
 * fill layer -> fill=node paint, stroke=none, stroke-width=0;
 * stroke layer -> fill=none, stroke=node paint;
 * fill-and-stroke -> the actual native rect and W,H dash cycle.
 * A fill or stroke CSS declaration can override those attributes on every
 * leaf. This module intentionally does not infer that provenance from color.
 */
type StrokePolicy = {
  readonly lineCap: "butt";
  readonly lineJoin: "miter";
  readonly miterLimit: 4;
};

export type FlowDetailRectanglePaintPart = StrokePolicy &
  (
    | (Extract<FlowDetailRectanglePart, { kind: "rect" }> & {
        readonly layer: "fill-and-stroke";
      })
    | {
        readonly kind: "path";
        readonly role: "body" | "tag";
        readonly layer: "fill" | "stroke";
        readonly commands: readonly FlowDetailRectangleCommand[];
        /** SVG may implicitly close fill, but NEVER synthesize a stroked Z join. */
        readonly open: true;
        readonly fillRule: "nonzero" | "evenodd";
      }
  );
