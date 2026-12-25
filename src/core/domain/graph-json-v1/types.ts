import { type MermaidFamilyId } from "../mermaid-families.js";
import { type ResetFieldTarget } from "./reset-field-target.js";
import {
  type ResetFieldCategory,
  type ResetValueSource,
  type ResetValueState,
} from "./reset-policy.js";

/** GraphJson v1 is the only persistent diagram contract. */
export const GRAPH_JSON_V1_VERSION = 1 as const;

export const GRAPH_JSON_V1_SCHEMA_ID =
  "https://plotbear.github.io/BearGraph/beargraph-v1.schema.json" as const;

export type JsonPrimitive = string | number | boolean | null;

export type JsonValue = JsonPrimitive | JsonObject | readonly JsonValue[];

export interface JsonObject {
  readonly [key: string]: JsonValue;
}

/** Source-authored C4 data. Omitted paint and layout values stay omitted. */
export type C4RelationTypeV1 =
  "rel" | "birel" | "rel_u" | "rel_d" | "rel_l" | "rel_r" | "rel_b";

export interface C4ElementAuthorDataV1 {
  readonly shape?: string;
  readonly sprite?: string;
  readonly tags?: string;
  readonly link?: string;
  readonly bgColor?: string;
  readonly fontColor?: string;
  readonly borderColor?: string;
  readonly shadowing?: string;
  readonly legendText?: string;
  readonly legendSprite?: string;
}

export interface C4ComponentDataV1 extends C4ElementAuthorDataV1 {
  readonly label?: string;
  readonly title?: string;
  readonly description?: string;
  readonly technology?: string;
  readonly c4Type?: string;
  readonly boundaryType?: string;
  readonly nodeType?: "node" | "nodeL" | "nodeR";
}

export interface C4RelationDataV1 {
  readonly label?: string;
  readonly technology?: string;
  readonly description?: string;
  readonly c4RelationType?: C4RelationTypeV1;
  readonly offsetX?: number;
  readonly offsetY?: number;
  readonly textColor?: string;
  readonly lineColor?: string;
  readonly sprite?: string;
  readonly tags?: string;
  readonly link?: string;
}

export const TREE_LAYOUT_MODES = [
  "auto",
  "right",
  "left",
  "custom",
  "inline",
] as const;

export type TreeLayoutMode = (typeof TREE_LAYOUT_MODES)[number];

export const TREEVIEW_ICON_THEMES = [
  "bootstrap",
  "bootstrap-color",
  "none",
] as const;

export type TreeViewIconTheme = (typeof TREEVIEW_ICON_THEMES)[number];

export interface TreeLayoutV1 {
  readonly mode: TreeLayoutMode;
  readonly sides?: Readonly<Record<string, "left" | "right">>;
  /** Indented-only options; omitted values retain native defaults and legacy inline behavior. */
  readonly dropCap?: boolean;
  readonly indent?: number;
  readonly align?: "start" | "center";
  /** Editor presentation preference; not part of Mermaid TreeView source semantics. */
  readonly iconTheme?: TreeViewIconTheme;
}

export interface PageV1 {
  readonly width: number;
  readonly height: number;
  readonly background?: string;
}

export interface GraphInputSourceV1 {
  readonly format: "beargraph" | "graphjson";
  readonly version?: string;
  readonly family?: MermaidFamilyId;
  readonly entrypoint?: string;
}

export interface GraphAccessibilityV1 {
  readonly name?: string;
  readonly description?: string;
}

export type GraphRoutingStyleV1 = "orthogonal" | "diagonal" | "bezier";

/** Structured options for Mermaid output. */
export interface MermaidConfigV1 {
  readonly version: 1;
  readonly value: JsonObject;
}

/** Explicit rendering intent, independent of provenance and restoration eligibility.
 * Legacy omission is unknown, never proof of either native or custom rendering.
 * A native consumer must obtain a current, verified runtime scene separately.
 */
export interface RenderingModeV1 {
  readonly version: 1;
  readonly mode: "native" | "custom";
}

/** Partial per-value declarations, never a complete-document reset certificate.
 * For editor sources observed is the override and nativeBase is a separate,
 * current authored or explicitly derived value. Omitted nativeBase is unknown; absence is explicit.
 */
export interface FieldProvenanceEntryV1 {
  readonly target: ResetFieldTarget;
  readonly category: ResetFieldCategory;
  readonly source: ResetValueSource;
  readonly observed: ResetValueState;
  readonly nativeBase?: ResetValueState;
  /** Present baseline source; omission retains the historic native default. */
  readonly nativeBaseSource?: "native" | "derived";
}

export interface FieldProvenanceV1 {
  readonly version: 1;
  readonly entries: readonly FieldProvenanceEntryV1[];
}

/** Product diagram palette identity, separate from source-authored Mermaid config. */
export interface DiagramThemeV1 {
  readonly version: 1;
  /** Open identity: a newer catalog entry must survive an older editor reopen. */
  readonly id: string;
  /** Diagram-wide theme fill strength, independent of strokes and text. Omitted means 1. */
  readonly fillOpacity?: number;
}

export interface GraphMetadataV1 {
  /** Sole document-type authority. Every component and connection must belong to this family. */
  readonly diagramType: MermaidFamilyId;
  /** Document-level renderer preference. Connection-level route.mode remains independent. */
  readonly routingStyle?: GraphRoutingStyleV1;
  readonly title?: string;
  readonly description?: string;
  readonly accessibility?: GraphAccessibilityV1;
  readonly inputs?: readonly GraphInputSourceV1[];
  readonly c4View?:
    "C4Context" | "C4Container" | "C4Component" | "C4Dynamic" | "C4Deployment";
  readonly mermaidConfig?: MermaidConfigV1;
  readonly diagramTheme?: DiagramThemeV1;
  /** Document-wide rectangular SVG backplates; omitted means hidden. */
  readonly shapeBackground?: boolean;
  readonly renderingMode?: RenderingModeV1;
  readonly fieldProvenance?: FieldProvenanceV1;
  /** Explicit Flowchart class/inline declaration relationships, never computed CSS. */
  readonly flowchartStyles?: FlowchartStylesV1;
  /** Official Usecase class/inline declaration relationships; never computed CSS. */
  readonly usecaseStyles?: UsecaseStylesV1;
  /** Ordered State author declarations; renderer-compiled CSS is never persisted. */
  readonly stateStyles?: StateStylesV1;
}

export interface StateStylesV1 {
  readonly version: 1;
  readonly classes: readonly {
    readonly name: string;
    readonly declarations: readonly string[];
  }[];
  /** Author bindings which the official DB retains without producing a rendered node. */
  readonly unbound: readonly {
    readonly id: string;
    readonly classNames: readonly string[];
    readonly inlineStyles: readonly string[];
  }[];
}

export type FlowchartPaintV1 = Pick<
  ComponentStyleV1,
  | "fill"
  | "stroke"
  | "strokeWidth"
  | "textColor"
  | "fillOpacity"
  | "strokeOpacity"
  | "strokeDasharray"
>;

/** Explicit class/inline author declarations, never measured font facts.
 * Sizes use the same canonical points as ordinary GraphJSON text styles. */
export interface FlowchartTypographyV1 {
  readonly fontFamily?: string;
  readonly fontSizePt?: number;
  readonly fontWeight?: number | "bolder" | "lighter";
  readonly fontStyle?: "normal" | "italic" | "oblique";
}

export interface FlowchartStylesV1 {
  readonly version: 1;
  /** Official class-definition insertion order affects SVG CSS precedence. */
  readonly classes: readonly {
    readonly name: string;
    readonly paint: FlowchartPaintV1;
    readonly typography?: FlowchartTypographyV1;
  }[];
  /** classes excludes only the first, implicit default membership. */
  readonly nodes: readonly {
    readonly componentId: string;
    readonly classes: readonly string[];
    readonly inline: FlowchartPaintV1;
    readonly inlineTypography?: FlowchartTypographyV1;
  }[];
  /** Final official linkStyle default declaration, separate from edge classes. */
  readonly edgeDefaults?: { readonly paint: FlowchartPaintV1 };
  /** Stable GraphJSON identity, never a persisted Mermaid edge ordinal.
   * linkStyle is the final indexed declaration, not `style edgeId` syntax. */
  readonly connections?: readonly {
    readonly connectionId: string;
    readonly classes: readonly string[];
    readonly linkStyle?: FlowchartPaintV1;
  }[];
}

export type UsecasePaintV1 = FlowchartPaintV1;

export interface UsecaseStylesV1 {
  readonly version: 1;
  readonly classes: readonly {
    readonly name: string;
    readonly paint: UsecasePaintV1;
  }[];
  readonly nodes: readonly {
    readonly componentId: string;
    readonly classes: readonly string[];
    readonly inline: UsecasePaintV1;
  }[];
  readonly connections: readonly {
    readonly connectionId: string;
    readonly classes: readonly string[];
    readonly inline: UsecasePaintV1;
  }[];
}

/** A package/distribution version. It is independent from any definition revision. */
export type LibraryPackageVersionV1 = string;

/** A positive-integer revision of one component or connection definition. */
export type DefinitionRevisionV1 = number;

export interface LibraryRefV1 {
  /** Stable document-local package identity, also used as the libraries[] key. */
  readonly package: string;
  /** Version of the package/distribution, never a component or connection revision. */
  readonly version: LibraryPackageVersionV1;
}

export interface BoundsV1 {
  readonly x?: number;
  readonly y?: number;
  readonly width: number;
  readonly height: number;
}

/** 文字只持久化 pt 字号；运行渲染固定按 1pt = 96/72px 换算，字体身份不属于 GraphJson 协议。 */
export interface TextStyleV1 {
  readonly fontSizePt: number;
}

export interface ThemeV1 {
  readonly tokens: Readonly<Record<string, string | number>>;
  readonly text: TextStyleV1;
}

export interface ComponentStyleV1 {
  readonly fill?: string;
  readonly stroke?: string;
  readonly strokeWidth?: number;
  /** Explicit author paint; never populated from the current Mermaid theme. */
  readonly textColor?: string;
  readonly fillOpacity?: number;
  readonly strokeOpacity?: number;
  readonly strokeDasharray?: readonly number[];
  readonly text?: Partial<TextStyleV1>;
  readonly objects?: Readonly<Record<string, JsonObject>>;
}

export interface PlacementV1 {
  readonly parentId: string | null;
  readonly slotId?: string;
  readonly order: number;
  readonly mode: "free" | "managed";
}

export interface ComponentPortBindingV1 {
  readonly scope: "component";
}

export interface ObjectPortBindingV1 {
  readonly scope: "object";
  readonly objectId: string;
  readonly role: string;
}

export type PortBindingV1 = ComponentPortBindingV1 | ObjectPortBindingV1;

export interface PortPositionV1 {
  readonly side: "top" | "right" | "bottom" | "left";
  readonly offset: number;
}

/**
 * Component-bound ports use the declarative rule id as their persisted port id.
 * Object-bound rules fan out into distinct instances, so every object port must
 * carry the exact ruleId that created it.
 */
export interface ComponentPortV1 {
  readonly id: string;
  readonly ruleId?: never;
  readonly bind: ComponentPortBindingV1;
  readonly position: PortPositionV1;
}

export interface ObjectPortV1 {
  readonly id: string;
  readonly ruleId: string;
  readonly bind: ObjectPortBindingV1;
  readonly position: PortPositionV1;
}

export type PortV1 = ComponentPortV1 | ObjectPortV1;

export interface ComponentV1 {
  readonly id: string;
  /** Exact top-level component alias in the diagram-family protocol whitelist. */
  readonly kind: string;
  /** Mermaid family of this component; must equal metadata.diagramType. */
  readonly semanticFamily: MermaidFamilyId;
  /** N: insertable-shape only; C/D: the family root only. Must match the exact kind alias. */
  readonly semanticKind: string;
  /** Revision of this exact component definition within libraryRef. */
  readonly version: DefinitionRevisionV1;
  readonly libraryRef: string;
  /** Optional reference into the document assets[] table; never embeds resource bytes. */
  readonly assetRef?: string;
  readonly placement: PlacementV1;
  readonly bounds: BoundsV1;
  readonly rotation?: number;
  /** objects[].type is family-closed; C/D fields and references require the production registry schema. */
  readonly data: JsonObject;
  /** layout.shapeScale stores original SVG body dimensions (baseWidth/baseHeight).
   * layout.shapeBackground explicitly enables the optional rectangular backplate.
   * Both are editor presentation, never Mermaid semantic content. */
  readonly layout: JsonObject;
  readonly style: ComponentStyleV1;
  readonly ports: readonly PortV1[];
}

export interface ConnectionEndpointV1 {
  readonly componentId: string;
  readonly portId: string;
  readonly objectId?: string;
  /** Runtime contour attachment policy. Omitted means fixed for existing files;
   * auto must be explicitly authored by a producer with known provenance.
   * Canonical portId/objectId and the port's own position remain unchanged. */
  readonly attachment?: "auto" | "fixed";
}

export interface RoutePointV1 {
  readonly x: number;
  readonly y: number;
}

export interface ConnectionRouteV1 {
  readonly mode: "auto" | "orthogonal" | "straight";
  readonly controlPoints?: readonly RoutePointV1[];
}

export interface ConnectionStyleV1 {
  readonly stroke?: string;
  readonly strokeWidth?: number;
  readonly lineType?: "solid" | "dashed" | "dotted";
  readonly startMarker?: string;
  readonly endMarker?: string;
  readonly text?: TextStyleV1;
}

export interface ConnectionV1 {
  readonly id: string;
  /** Exact connector alias or production connection.flow/connection.relation transport kind. */
  readonly kind: string;
  /** Mermaid family of this semantic connector; must equal metadata.diagramType. */
  readonly semanticFamily: MermaidFamilyId;
  /** Exact semantic connector kind registered for semanticFamily; never a visual kind suffix. */
  readonly semanticKind: string;
  /** Revision of this exact connection definition within libraryRef. */
  readonly version: DefinitionRevisionV1;
  readonly libraryRef: string;
  readonly ownerId: string | null;
  readonly source: ConnectionEndpointV1;
  readonly target: ConnectionEndpointV1;
  readonly data: JsonObject;
  readonly route: ConnectionRouteV1;
  readonly style: ConnectionStyleV1;
}

export interface AssetRefV1 {
  readonly id: string;
  readonly kind: "image" | "icon";
  readonly bundlePath?: string;
  readonly uri?: string;
  readonly mediaType?: string;
  readonly sha256: string;
}

export interface GraphJsonV1 {
  readonly geometry?: import("../../../renderer/index.js").Geometry;
  readonly format: "beargraph";
  readonly schemaVersion: typeof GRAPH_JSON_V1_VERSION;
  readonly id: string;
  readonly page: PageV1;
  readonly metadata: GraphMetadataV1;
  readonly libraries: Readonly<Record<string, LibraryRefV1>>;
  readonly theme: ThemeV1;
  readonly components: readonly ComponentV1[];
  readonly connections: readonly ConnectionV1[];
  readonly assets: readonly AssetRefV1[];
}
