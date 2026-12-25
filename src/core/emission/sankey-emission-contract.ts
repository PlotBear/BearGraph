import {
  resolveSankeyContent,
  type SankeyContentNode,
  type SankeyContentValue,
} from "../domain/graph-json-v1/sankey-content.js";
import { type GraphJsonV1 } from "../domain/graph-json-v1/types.js";
import { hashText } from "../shared/hash.js";

export interface SankeyEmissionNode extends SankeyContentNode {
  readonly nativeId: string;
  /** Official DB insertion order, from first endpoint occurrence in CSV. */
  readonly nativeIndex: number;
}

export interface SankeyEmissionValue extends SankeyContentValue {
  readonly sourceNativeId: string;
  readonly targetNativeId: string;
  readonly sourceIndex: number;
  /** Actual one-based source line, including accepted config frontmatter. */
  readonly line: number;
}

export interface SankeyEmission {
  readonly version: 1;
  readonly family: "sankey";
  readonly componentId: string;
  readonly graphHash: string;
  readonly source: string;
  readonly sourceHash: string;
  readonly nodes: readonly SankeyEmissionNode[];
  readonly values: readonly SankeyEmissionValue[];
}

const issued = new WeakMap<SankeyEmission, string>();

function fail(code: string): never {
  throw new TypeError(`SANKEY_EMISSION_${code}`);
}

/** Collector only. Source text is written solely by to-mermaid.ts, after its
 * nativeFieldView. No label lookup after rendering can issue this provenance. */
export class SankeyEmissionCollector {
  private readonly snapshot: string;
  private readonly expected: ReturnType<typeof resolveSankeyContent>;
  private readonly declarations = new Map<string, SankeyContentNode>();
  private readonly nodes: SankeyEmissionNode[] = [];
  private readonly seenNodes = new Set<string>();
  private readonly values: SankeyEmissionValue[] = [];
  private started = false;
  private finished = false;
  constructor(graph: GraphJsonV1) {
    this.expected = resolveSankeyContent(graph);
    this.snapshot = JSON.stringify(graph);
  }
  begin(componentId: string): void {
    if (
      this.started ||
      this.finished ||
      componentId !== this.expected.componentId
    )
      fail("TRAVERSAL");
    this.started = true;
  }
  node(node: SankeyContentNode): void {
    const expected = this.expected.nodes[this.declarations.size];
    if (
      !this.started ||
      this.finished ||
      !expected ||
      JSON.stringify(node) !== JSON.stringify(expected) ||
      this.declarations.has(node.objectId)
    )
      fail("TRAVERSAL");
    this.declarations.set(node.objectId, Object.freeze({ ...node }));
  }
  value(
    value: SankeyContentValue,
    sourceNativeId: string,
    targetNativeId: string,
    line: number,
  ): void {
    const expected = this.expected.values[this.values.length];
    if (
      !this.started ||
      this.finished ||
      this.declarations.size !== this.expected.nodes.length ||
      !expected ||
      JSON.stringify(value) !== JSON.stringify(expected) ||
      !Number.isSafeInteger(line) ||
      line < 2 ||
      (this.values.length > 0 &&
        line <= this.values[this.values.length - 1]!.line)
    )
      fail("TRAVERSAL");
    for (const [id, nativeId] of [
      [value.sourceId, sourceNativeId],
      [value.targetId, targetNativeId],
    ] as const) {
      const node = this.declarations.get(id);
      if (!node || node.label !== nativeId) fail("TRAVERSAL");
      if (!this.seenNodes.has(id)) {
        this.seenNodes.add(id);
        this.nodes.push(
          Object.freeze({ ...node, nativeId, nativeIndex: this.nodes.length }),
        );
      }
    }
    this.values.push(
      Object.freeze({
        ...value,
        sourceNativeId,
        targetNativeId,
        sourceIndex: this.values.length,
        line,
      }),
    );
  }
  finish(source: string, prefixLines: number): SankeyEmission {
    if (
      !this.started ||
      this.finished ||
      this.values.length !== this.expected.values.length ||
      this.nodes.length !== this.expected.nodes.length ||
      !Number.isSafeInteger(prefixLines) ||
      prefixLines < 0 ||
      typeof source !== "string" ||
      !source
    )
      fail("TRAVERSAL");
    this.finished = true;
    const emission: SankeyEmission = Object.freeze({
      version: 1,
      family: "sankey",
      componentId: this.expected.componentId,
      graphHash: hashText(this.snapshot),
      source,
      sourceHash: hashText(source),
      nodes: Object.freeze(this.nodes),
      values: Object.freeze(
        this.values.map((row) =>
          Object.freeze({ ...row, line: row.line + prefixLines }),
        ),
      ),
    });
    issued.set(emission, this.snapshot);
    return emission;
  }
}
