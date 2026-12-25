import { type FlowDetailRectangleEffects } from "./flow-detail-rectangle-effects.js";
import { flowchartPaint } from "../domain/graph-json-v1/flowchart-styles.js";
import { type FlowDetailRectanglePaintPart } from "../shapes/flow-detail-rectangle-paint.js";

/** Private view data only. No new GraphJson, T37, public barrel or vector field.
 * Pinned authority: Mermaid 12.2.0 flow styles + compileStyles/nodeStyles.
 * The generic `.node path` CSS overrides RoughSVG presentation attributes even
 * in Classic. Do not read the paint helper's layers as computed browser ink.
 * Neo supports the pinned native offset-alpha group and horizontal gradient;
 * arbitrary CSS filters and themeCSS remain outside this private subset.
 * Unsupported inputs retain the caller's existing path, without a parity claim.
 */
export interface FlowDetailRectangleLeaf {
  readonly primitive: FlowDetailRectanglePaintPart;
  readonly fill: string;
  readonly stroke: string;
  readonly strokeWidth: number;
  readonly fillOpacity: number;
  readonly strokeOpacity: number;
  readonly dashArray: readonly number[];
}

export interface FlowDetailRectanglePresentation {
  readonly effect?: FlowDetailRectangleEffects;
  readonly look: "classic" | "neo";
  readonly theme: "default" | "redux-color";
  readonly rough: {
    readonly fill: string;
    readonly stroke: string;
    readonly strokeWidth: number;
  };
  readonly provenance: {
    readonly themeCss: {
      readonly fill: string;
      readonly stroke: string;
      readonly strokeWidth: number;
    };
    readonly classDefinitions: readonly {
      readonly name: string;
      readonly paint: ReturnType<typeof flowchartPaint>;
    }[];
    readonly membership: readonly string[];
    readonly inline: ReturnType<typeof flowchartPaint>;
    readonly compiled: ReturnType<typeof flowchartPaint>;
  };
  readonly leaves: readonly FlowDetailRectangleLeaf[];
}
