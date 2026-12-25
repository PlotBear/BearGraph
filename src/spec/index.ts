import schema from "./schema.json" with { type: "json" };
export const graphSchema: object = schema;
export const schemaVersion = 1 as const;
export type Point = { x: number; y: number };
export type Bounds = { width: number; height: number; x?: number; y?: number };
export type Data = Record<string, unknown>;
export interface Port {
  id: string;
  ruleId?: string;
  bind:
    | { scope: "component" }
    | { scope: "object"; objectId: string; role: string };
  position: { side: "left" | "right" | "top" | "bottom"; offset: number };
}
interface ElementBase {
  id: string;
  kind: string;
  semanticFamily: string;
  semanticKind: string;
  version: number;
  libraryRef: string;
  data: Data;
}
export interface Node extends ElementBase {
  placement: {
    parentId: string | null;
    order: number;
    mode: "free" | "managed";
    slotId?: string;
  };
  bounds: Bounds;
  rotation?: number;
  assetRef?: string;
  layout: Data;
  ports: Port[];
  style: {
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
    textColor?: string;
    fillOpacity?: number;
    strokeOpacity?: number;
    strokeDasharray?: number[];
    text?: { fontSizePt?: number };
    objects?: Record<string, Data>;
  };
}
export type Endpoint = {
  componentId: string;
  portId: string;
  objectId?: string;
  attachment?: "auto" | "fixed";
};
export interface Edge extends ElementBase {
  ownerId: string | null;
  source: Endpoint;
  target: Endpoint;
  route: { mode: "auto" | "orthogonal" | "straight"; controlPoints?: Point[] };
  style: {
    stroke?: string;
    strokeWidth?: number;
    lineType?: "solid" | "dashed" | "dotted";
    startMarker?: string;
    endMarker?: string;
    text?: { fontSizePt: number };
  };
}
export interface Graph {
  geometry?: import("../renderer/index.js").Geometry;
  format: "beargraph";
  schemaVersion: 1;
  id: string;
  page: { width: number; height: number; background?: string };
  metadata: Data & { diagramType: string };
  libraries: Record<string, { package: string; version: string }>;
  theme: {
    tokens: Record<string, string | number>;
    text: { fontSizePt: number };
  };
  components: Node[];
  connections: Edge[];
  assets: Array<Data & { id: string; kind: string; sha256: string }>;
}
