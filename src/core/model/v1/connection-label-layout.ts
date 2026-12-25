import { type Point } from "./vector-geometry.js";

/** Runtime provenance only, never a GraphJson field or a geometry inference. */
export interface ConnectionLabelAnchor {
  readonly kind: "path-midpoint";
  readonly connectionId: string;
  readonly points: readonly Point[];
  readonly bounds: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
}
