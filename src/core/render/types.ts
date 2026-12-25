import {
  type GraphJsonV1,
  type JsonObject,
} from "../domain/graph-json-v1/types.js";
import {
  type ComponentLookup,
  type ComponentDefinition,
  type ComponentDefinitionRegistry,
} from "../components/types.js";
import { type ArchitectureTextMeasure } from "../model/architecture-text-host.js";
import { type SharedLayoutSnapshot } from "../model/v1/layout-snapshot.js";
import { type ValidationIssue as GraphJsonV1Issue } from "../domain/graph-json-v1/diagnostics.js";

export const GRAPHJSON_RENDERER_PACKAGE_VERSION = "0.1.0" as const;

export const RENDERER_COMPONENT_RESOLVER_PROTOCOL_VERSION = 0 as const;

export const RENDERER_ACCEPTED_SCHEMA_VERSIONS = Object.freeze([1] as const);

export interface RendererAssetResolver {
  resolve(assetId: string): string | undefined;
}

export interface RendererComponentResolver {
  resolve(lookup: ComponentLookup): ComponentDefinition<JsonObject> | undefined;
}

export type RendererSemanticEventType =
  "componentClick" | "componentActivate" | "objectClick" | "portClick";

export interface RendererSemanticEvent {
  readonly type: RendererSemanticEventType;
  readonly componentId: string;
  readonly objectId: string | null;
  readonly portId: string | null;
}

export type RendererEventListener = (event: RendererSemanticEvent) => void;

export interface RendererObservedDiagnostic {
  readonly kind: "diagnostic";
  readonly code: string;
  readonly severity: "warning" | "error";
  readonly message: string;
  readonly jsonPointer: string;
  readonly componentId?: string;
  readonly objectId?: string;
  readonly connectionId?: string;
}

export interface RendererObservedState {
  readonly kind: "state";
  readonly state: "idle" | "updating" | "disposed";
  readonly appliedRevision: number;
  readonly generation: number;
}

export interface GraphJsonRendererObservers {
  onDiagnostic?(diagnostic: RendererObservedDiagnostic): void;
  onStateChange?(state: RendererObservedState): void;
}

export interface GraphJsonRendererOptions {
  readonly layout: (
    graph: GraphJsonV1,
    options: {
      registry: RendererComponentResolver;
      architectureTextMeasure?: ArchitectureTextMeasure;
    },
  ) => SharedLayoutSnapshot;
  /** Defaults to the container document canvas for architecture diagrams. */
  readonly architectureTextMeasure?: ArchitectureTextMeasure;
  readonly container: HTMLElement;
  readonly registry: ComponentDefinitionRegistry;
  readonly initialDocument?: GraphJsonV1;
  readonly assets?: RendererAssetResolver;
  readonly resolver?: RendererComponentResolver;
  readonly observers?: GraphJsonRendererObservers;
}

export interface RenderToSvgOptions {
  readonly layout: (
    graph: GraphJsonV1,
    options: {
      registry: RendererComponentResolver;
      architectureTextMeasure?: ArchitectureTextMeasure;
    },
  ) => SharedLayoutSnapshot;
  /** Required when rendering architecture diagrams without a mounted host. */
  readonly architectureTextMeasure?: ArchitectureTextMeasure;
  readonly registry: ComponentDefinitionRegistry;
  readonly resolver?: RendererComponentResolver;
  readonly assets?: RendererAssetResolver;
}

export interface RendererDiagnosticResult {
  readonly issues: readonly GraphJsonV1Issue[];
}

export interface GraphJsonRenderer {
  readonly packageVersion: typeof GRAPHJSON_RENDERER_PACKAGE_VERSION;
  readonly protocolVersion: typeof RENDERER_COMPONENT_RESOLVER_PROTOCOL_VERSION;
  readonly acceptedSchemaVersions: typeof RENDERER_ACCEPTED_SCHEMA_VERSIONS;
  readonly disposed: boolean;
  update(next: GraphJsonV1): Promise<readonly GraphJsonV1Issue[]>;
  on(
    type: RendererSemanticEventType,
    listener: RendererEventListener,
  ): () => void;
  dispose(): Promise<void>;
}

export class GraphJsonRendererError extends Error {
  readonly code: string;
  readonly issues: readonly GraphJsonV1Issue[];

  constructor(
    code: string,
    message: string,
    issues: readonly GraphJsonV1Issue[] = [],
  ) {
    super(`${code}: ${message}`);
    this.name = "GraphJsonRendererError";
    this.code = code;
    this.issues = issues;
  }
}
