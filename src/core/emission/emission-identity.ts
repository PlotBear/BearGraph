import { type NFamilyIdentityLocator } from "./n-family-emission-resolution.js";
import { type StructuralIdentityLocator } from "./structural-emission.js";
import { type ClassIdentityLocator } from "./class-emission-types.js";
import { type GitgraphIdentityLocator } from "./gitgraph-emission-types.js";
import { type ErIdentityLocator } from "./er-emission-types.js";
import { type StateIdentityLocator } from "./state-emission-resolution.js";
import { type RequirementIdentityLocator } from "./requirement-emission-resolution.js";
import { type JourneyIdentityLocator } from "./journey-emission-types.js";
import { type GraphJsonV1 } from "../domain/graph-json-v1/types.js";
import { hashText } from "../shared/hash.js";

/** Ephemeral emission sidecar, never a persisted layout or restore certificate. */
export type MermaidIdentityTarget =
  | { readonly kind: "component"; readonly componentId: string }
  | { readonly kind: "connection"; readonly connectionId: string }
  | {
      readonly kind: "object";
      readonly componentId: string;
      readonly objectId: string;
    };

export type MermaidIdentityLocator =
  | NFamilyIdentityLocator
  | StructuralIdentityLocator
  | {
      readonly kind: "architecture-object";
      readonly id: string;
      readonly collection: "groups" | "services" | "junctions";
    }
  | {
      readonly kind: "architecture-relation";
      readonly index: number;
      readonly sourceId: string;
      readonly targetId: string;
    }
  | { readonly kind: "architecture-alignment"; readonly index: number }
  | {
      readonly kind: "eventmodeling-frame";
      readonly name: string;
      readonly projection: "frame" | "entity" | "inline-data";
    }
  | {
      readonly kind: "eventmodeling-data-entity";
      readonly index: number;
      readonly name: string;
    }
  | ClassIdentityLocator
  | GitgraphIdentityLocator
  | ErIdentityLocator
  | StateIdentityLocator
  | RequirementIdentityLocator
  | JourneyIdentityLocator
  | {
      readonly kind: "swimlanes-node";
      readonly id: string;
      readonly group: boolean;
    }
  | {
      readonly kind: "swimlanes-edge";
      readonly index: number;
      readonly sourceId: string;
      readonly targetId: string;
    }
  | {
      readonly kind: "zenuml-source";
      readonly type: string;
      readonly ordinal: number;
    }
  | {
      readonly kind: "block-node";
      readonly id: string;
      readonly path: string;
      readonly group: boolean;
    }
  | {
      readonly kind: "block-spacer";
      readonly path: string;
      readonly count: number;
    }
  | { readonly kind: "block-columns" }
  | {
      readonly kind: "block-edge";
      readonly index: number;
      readonly sourceId: string;
      readonly targetId: string;
    }
  | { readonly kind: "diagram" }
  | { readonly kind: "setting"; readonly name: "title" | "showData" }
  | {
      readonly kind: "flow-node";
      readonly id: string;
      readonly isGroup: boolean;
    }
  | {
      readonly kind: "flow-edge";
      readonly index: number;
      readonly sourceId: string;
      readonly targetId: string;
    }
  | {
      readonly kind: "sequence-actor";
      readonly id: string;
      readonly creationIndex?: number;
      readonly destructionIndex?: number;
    }
  | {
      readonly kind: "sequence-event";
      readonly events: readonly {
        readonly index: number;
        readonly type: number;
      }[];
      /** Empty notes emitted only to initialize official empty-fragment bounds. */
      readonly layoutEvents?: readonly {
        readonly index: number;
        readonly type: 2;
      }[];
    }
  | {
      readonly kind: "mindmap-node";
      readonly index: number;
      readonly parentIndex: number | null;
    }
  | {
      readonly kind: "treeview-node";
      readonly index: number;
      readonly parentIndex: number | null;
    }
  | { readonly kind: "pie-slice"; readonly index: number };

export interface MermaidEmissionIdentity {
  readonly target: MermaidIdentityTarget;
  readonly locator: MermaidIdentityLocator;
  /** One-based source lines, including the emitted config frontmatter. */
  readonly lineStart: number;
  readonly lineEnd: number;
}

export interface MermaidIdentityEmission {
  readonly version: 1;
  readonly family: string;
  readonly graphHash: string;
  readonly source: string;
  readonly sourceHash: string;
  readonly coverage: "complete" | "incomplete" | "unsupported";
  readonly identities: readonly MermaidEmissionIdentity[];
  readonly unmapped: readonly MermaidIdentityTarget[];
}

const PILOTS = new Set([
  "architecture",
  "eventmodeling",
  "swimlanes",
  "zenuml",
  "block",
  "er",
  "flowchart",
  "sequence",
  "pie",
  "mindmap",
  "treeview",
  "class",
  "state",
  "requirement",
  "gitgraph",
  "journey",
  "usecase",
  "c4",
  "ishikawa",
  "wardley",
  "cynefin",
]);

const keyOf = (target: MermaidIdentityTarget): string =>
  target.kind === "component"
    ? JSON.stringify([target.kind, target.componentId])
    : target.kind === "connection"
      ? JSON.stringify([target.kind, target.connectionId])
      : JSON.stringify([target.kind, target.componentId, target.objectId]);

/** Called by the sole emitter at the moment it writes each statement. */
export class MermaidIdentityCollector {
  private readonly expected = new Map<string, MermaidIdentityTarget>();
  private readonly emitted = new Map<string, MermaidEmissionIdentity>();
  private readonly graphHash: string;
  private readonly family: string;

  constructor(graph: GraphJsonV1) {
    this.family = graph.metadata.diagramType;
    this.graphHash = hashText(JSON.stringify(graph));
    const expect = (target: MermaidIdentityTarget): void => {
      const key = keyOf(target);
      if (this.expected.has(key))
        throw new Error(`MERMAID_IDENTITY_DUPLICATE: ${key}`);
      this.expected.set(key, Object.freeze(target));
    };
    for (const c of graph.components) {
      expect({ kind: "component", componentId: c.id });
      if (Array.isArray(c.data.objects))
        for (const raw of c.data.objects) {
          if (
            !raw ||
            typeof raw !== "object" ||
            Array.isArray(raw) ||
            typeof raw.id !== "string" ||
            !raw.id
          ) {
            throw new Error("MERMAID_IDENTITY_OBJECT_ID_MISSING");
          }
          // Event Modeling slices are GraphJSON containers without Mermaid syntax.
          if (this.family === "eventmodeling" && raw.type === "slice") continue;
          expect({ kind: "object", componentId: c.id, objectId: raw.id });
        }
    }
    for (const c of graph.connections)
      expect({ kind: "connection", connectionId: c.id });
  }

  component(
    componentId: string,
    locator: MermaidIdentityLocator,
    lineStart: number,
    lineEnd = lineStart,
  ): void {
    this.add({ kind: "component", componentId }, locator, lineStart, lineEnd);
  }

  connection(
    connectionId: string,
    locator: MermaidIdentityLocator,
    lineStart: number,
    lineEnd = lineStart,
  ): void {
    this.add({ kind: "connection", connectionId }, locator, lineStart, lineEnd);
  }

  object(
    componentId: string,
    objectId: string,
    locator: MermaidIdentityLocator,
    lineStart: number,
    lineEnd = lineStart,
  ): void {
    this.add(
      { kind: "object", componentId, objectId },
      locator,
      lineStart,
      lineEnd,
    );
  }

  private add(
    target: MermaidIdentityTarget,
    locator: MermaidIdentityLocator,
    lineStart: number,
    lineEnd: number,
  ): void {
    const key = keyOf(target);
    if (!this.expected.has(key))
      throw new Error(`MERMAID_IDENTITY_UNEXPECTED: ${key}`);
    if (this.emitted.has(key))
      throw new Error(`MERMAID_IDENTITY_DUPLICATE: ${key}`);
    const frozenLocator =
      locator.kind === "sequence-event"
        ? Object.freeze({
            ...locator,
            events: Object.freeze(
              locator.events.map((e) => Object.freeze({ ...e })),
            ),
            ...(locator.layoutEvents
              ? {
                  layoutEvents: Object.freeze(
                    locator.layoutEvents.map((e) => Object.freeze({ ...e })),
                  ),
                }
              : {}),
          })
        : Object.freeze({ ...locator });
    this.emitted.set(
      key,
      Object.freeze({
        target: this.expected.get(key)!,
        locator: frozenLocator,
        lineStart,
        lineEnd,
      }),
    );
  }

  finish(source: string, prefixLines: number): MermaidIdentityEmission {
    const identities = Object.freeze(
      [...this.emitted.values()].map((entry) =>
        Object.freeze({
          ...entry,
          lineStart: entry.lineStart + prefixLines,
          lineEnd: entry.lineEnd + prefixLines,
        }),
      ),
    );
    const unmapped = Object.freeze(
      [...this.expected.entries()]
        .filter(([key]) => !this.emitted.has(key))
        .map(([, value]) => value),
    );
    return Object.freeze({
      version: 1,
      family: this.family,
      graphHash: this.graphHash,
      source,
      sourceHash: hashText(source),
      coverage: !PILOTS.has(this.family)
        ? "unsupported"
        : unmapped.length
          ? "incomplete"
          : "complete",
      identities,
      unmapped,
    });
  }
}
