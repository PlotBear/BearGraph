import {
  type GraphMetadataV1,
  type JsonObject,
} from "../domain/graph-json-v1/types.js";
import {
  isStateStyleName,
  isStateStyleDeclaration,
  stateStyleDataValid,
} from "../domain/graph-json-v1/state-styles.js";
import { type StateSemanticKind } from "./state-semantic-snapshot.js";

export type StateSemanticLocator =
  | {
      readonly kind: "state-node";
      readonly id: string;
      readonly isGroup: boolean;
      readonly parentId: string | null;
    }
  | {
      readonly kind: "state-region";
      readonly parentId: string;
      readonly index: number;
    }
  | {
      readonly kind: "state-note";
      readonly ownerId: string;
      readonly position: string;
    }
  | {
      readonly kind: "state-edge";
      readonly index: number;
      readonly sourceId: string | null;
      readonly targetId: string | null;
    }
  | {
      readonly kind: "state-terminator";
      readonly edgeIndex: number;
      readonly side: "source" | "target";
      readonly terminalKind: string;
    };

export interface StateSourceNode {
  readonly id: string;
  readonly kind: string;
  readonly data: JsonObject;
  readonly placement: {
    readonly parentId: string | null;
    readonly order: number;
  };
  readonly layout: { readonly direction?: unknown };
}

export interface StateSourceEdge {
  readonly id: string;
  readonly source: { readonly componentId: string };
  readonly target: { readonly componentId: string };
  readonly ownerId: string | null;
  readonly data: JsonObject;
}

export interface StateSourceGraph {
  readonly metadata?: Pick<
    GraphMetadataV1,
    "stateStyles" | "accessibility" | "title"
  >;
  readonly components: readonly StateSourceNode[];
  readonly connections: readonly StateSourceEdge[];
}

export interface StateSemanticIdentitySink {
  component(
    id: string,
    locator: StateSemanticLocator,
    start: number,
    end?: number,
  ): void;
  connection(
    id: string,
    locator: StateSemanticLocator,
    start: number,
    end?: number,
  ): void;
}

function fail(message: string): never {
  throw new Error(`STATE_SOURCE_UNREPRESENTABLE: ${message}`);
}

const lineText = (value: unknown): string => {
  if (typeof value !== "string" || /[\r\n\u0000]/.test(value))
    return fail("Expected one semantic text line.");
  return value;
};

const quote = (value: unknown): string =>
  `"${lineText(value).replace(/#/g, "#35;").replace(/"/g, "#34;")}"`;

const inline = (value: unknown): string => {
  const text = lineText(value);
  if (/[;]/.test(text) || text !== text.trim())
    fail(
      "Inline text cannot preserve semicolons or boundary whitespace through the pinned grammar.",
    );
  return text.replace(/#/g, "#35;");
};

const directions = new Set(["TB", "BT", "LR", "RL"]);

/** State branch for the sole emitter. No independent source cache or SVG path. */
export function emitStateSemanticSource(
  graph: StateSourceGraph,
  identity?: StateSemanticIdentitySink,
): string[] {
  const lines = ["stateDiagram-v2"];
  const authorStyles = graph.metadata?.stateStyles;
  const accessibility = graph.metadata?.accessibility;
  if (accessibility?.name !== undefined) {
    const name = lineText(accessibility.name);
    if (name !== name.trim())
      fail("Accessible name boundary whitespace is unrepresentable.");
    lines.push(`accTitle: ${name}`);
  }
  if (accessibility?.description !== undefined) {
    const description = accessibility.description;
    if (/[}\r\u0000]/.test(description) || description !== description.trim())
      fail("Accessible description cannot be preserved by the pinned grammar.");
    lines.push("accDescr {", description, "}");
  }
  const definitionNames = new Set<string>();
  for (const definition of authorStyles?.classes ?? []) {
    if (
      !isStateStyleName(definition.name) ||
      definitionNames.has(definition.name) ||
      !definition.declarations.length ||
      !definition.declarations.every(isStateStyleDeclaration)
    )
      fail("Invalid ordered class definition.");
    definitionNames.add(definition.name);
    lines.push(
      `classDef ${definition.name} ${definition.declarations.join(",")}`,
    );
  }
  const unboundIds = new Set<string>();
  for (const binding of authorStyles?.unbound ?? []) {
    if (
      !isStateStyleName(binding.id) ||
      unboundIds.has(binding.id) ||
      !binding.classNames.every(isStateStyleName) ||
      !binding.inlineStyles.every(isStateStyleDeclaration) ||
      (!binding.classNames.length && !binding.inlineStyles.length)
    )
      fail("Invalid unbound author binding.");
    unboundIds.add(binding.id);
  }
  const byId = new Map(graph.components.map((node) => [node.id, node]));
  if (byId.size !== graph.components.length)
    fail("Duplicate component identity.");
  const names = new Map<string, string>(),
    usedNames = new Set<string>();
  const specialNames = new Set(
    graph.components
      .filter((node) =>
        ["state.choice", "state.fork", "state.join"].includes(node.kind),
      )
      .map((node) => String(node.data.label)),
  );
  // Keep authored aliases when the pinned State lexer can read them in both
  // declarations and transitions. Reserve them before allocating fallbacks.
  const reserved =
    /^(?:click|href|default|scale|width|accTitle|accDescr|classDef|class|style|state|as|note|stateDiagram|direction|root|constructor|prototype|__proto__)$/i;
  const aliases = new Set(
    graph.components
      .filter(
        (node) =>
          (node.kind === "state.state" ||
            node.kind === "state.composite-state") &&
          /^[A-Za-z_][A-Za-z0-9_]*$/.test(node.id) &&
          !reserved.test(node.id) &&
          // The parser synthesizes <scope>_start and <scope>_end for [*].
          !/_(?:start|end)$/.test(node.id) &&
          !specialNames.has(node.id) &&
          !unboundIds.has(node.id),
      )
      .map((node) => node.id),
  );
  const supported = new Set<StateSemanticKind>([
    "state",
    "composite-state",
    "parallel-region",
    "choice",
    "fork",
    "join",
    "note",
    "terminator",
  ]);
  for (const [index, node] of graph.components.entries()) {
    if (
      !supported.has(node.kind.replace(/^state\./, "") as StateSemanticKind) ||
      !node.kind.startsWith("state.")
    )
      fail(`Unknown State kind ${node.kind}.`);
    if (node.kind === "state.terminator") {
      names.set(node.id, "[*]");
      continue;
    }
    if (["state.note", "state.parallel-region"].includes(node.kind)) continue;
    // Official choice/fork/join captions are their identifier. A subsequent
    // description statement changes their shape in the pinned parser.
    let name: string;
    if (["state.choice", "state.fork", "state.join"].includes(node.kind))
      name = lineText(node.data.label);
    else if (aliases.has(node.id)) name = node.id;
    else {
      name = `state_${index + 1}`;
      while (
        aliases.has(name) ||
        specialNames.has(name) ||
        usedNames.has(name) ||
        unboundIds.has(name)
      )
        name += "_";
    }
    if (
      !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ||
      usedNames.has(name) ||
      unboundIds.has(name)
    )
      fail("Special-state labels require distinct pinned-grammar identifiers.");
    usedNames.add(name);
    names.set(node.id, name);
  }
  for (const node of graph.components) {
    let current = node.placement.parentId;
    const seen = new Set([node.id]);
    while (current !== null) {
      const parent = byId.get(current);
      if (
        !parent ||
        !["state.composite-state", "state.parallel-region"].includes(
          parent.kind,
        ) ||
        seen.has(current)
      )
        fail("Invalid or cyclic State hierarchy.");
      seen.add(current);
      current = parent.placement.parentId;
    }
  }
  const noteOwners = new Set<string>();
  for (const node of graph.components.filter(
    (node) => node.kind === "state.note",
  )) {
    const ownerId = String(node.data.targetId);
    if (noteOwners.has(ownerId))
      fail("The pinned parser retains one note per owner.");
    noteOwners.add(ownerId);
  }
  const children = (id: string | null) =>
    graph.components
      .filter((node) => node.placement.parentId === id)
      .sort((a, b) => a.placement.order - b.placement.order);
  const parallelOwners = new Set(
    graph.components
      .filter(
        (node) =>
          node.kind === "state.composite-state" &&
          children(node.id).some(
            (child) => child.kind === "state.parallel-region",
          ),
      )
      .map((node) => node.id),
  );
  const declarationScopes = new Map<StateSourceEdge, string | null>();
  const earlyEdges = new Set<StateSourceEdge>();
  for (const edge of graph.connections) {
    let declarationScope = edge.ownerId;
    if (edge.ownerId !== null && parallelOwners.has(edge.ownerId)) {
      // A divided document has no statement position outside its regions.
      // Hoist its transitions through enclosing divided/region documents to
      // the nearest ordinary document, without changing canonical ownership.
      for (const endpoint of [
        edge.source.componentId,
        edge.target.componentId,
      ]) {
        let current: string | null = endpoint;
        while (current !== null && current !== edge.ownerId)
          current = byId.get(current)?.placement.parentId ?? null;
        if (current !== edge.ownerId)
          fail("Transition owner is not an ancestor of both endpoints.");
      }
      declarationScope = byId.get(edge.ownerId)!.placement.parentId;
      while (
        declarationScope !== null &&
        (parallelOwners.has(declarationScope) ||
          byId.get(declarationScope)!.kind === "state.parallel-region")
      ) {
        declarationScope = byId.get(declarationScope)!.placement.parentId;
      }
    }
    // Non-root references to nested descendants must precede the
    // real nested declarations, or the official parser reparents those descendants.
    const nestedReference =
      edge.ownerId !== null &&
      [edge.source.componentId, edge.target.componentId].some(
        (id) =>
          id !== edge.ownerId &&
          byId.get(id)?.placement.parentId !== edge.ownerId,
      );
    if (nestedReference)
      for (const endpoint of [
        edge.source.componentId,
        edge.target.componentId,
      ]) {
        let current: string | null = endpoint;
        while (current !== null && current !== edge.ownerId)
          current = byId.get(current)?.placement.parentId ?? null;
        if (current !== edge.ownerId)
          fail("Transition owner is not an ancestor of both endpoints.");
      }
    if (declarationScope !== edge.ownerId || nestedReference)
      earlyEdges.add(edge);
    declarationScopes.set(edge, declarationScope);
  }
  const direction = (value: unknown, depth: number) => {
    if (value === undefined) return;
    if (typeof value !== "string" || !directions.has(value))
      fail("Unsupported scope direction.");
    lines.push(`${"    ".repeat(depth)}direction ${value}`);
  };
  direction(children(null)[0]?.layout.direction, 1);
  let edgeIndex = 0;
  const emittedNodes = new Set<string>(),
    emittedEdges = new Set<string>();
  const emitEdges = (
    parentId: string | null,
    depth: number,
    hoisted: boolean,
  ): void => {
    const indent = "    ".repeat(depth);
    for (const edge of graph.connections.filter(
      (edge) =>
        declarationScopes.get(edge) === parentId &&
        earlyEdges.has(edge) === hoisted,
    )) {
      if (emittedEdges.has(edge.id)) fail("Duplicate transition identity.");
      const source = byId.get(edge.source.componentId),
        target = byId.get(edge.target.componentId);
      if (!source || !target || !names.has(source.id) || !names.has(target.id))
        fail("Transition endpoint is not connectable.");
      // [*] belongs to the document where it is written and cannot be hoisted.
      for (const [side, node] of [
        ["source", source],
        ["target", target],
      ] as const)
        if (node.kind === "state.terminator") {
          if (
            node.data.kind !== (side === "source" ? "start" : "end") ||
            node.placement.parentId !== parentId ||
            edge.ownerId !== parentId
          )
            fail("A terminator must retain its exact scope and side.");
        }
      const from = names.get(source.id)!,
        to = names.get(target.id)!,
        label = edge.data.label ?? "";
      lines.push(
        `${indent}${from} --> ${to}${label === "" ? "" : ` : ${inline(label)}`}`,
      );
      identity?.connection(
        edge.id,
        {
          kind: "state-edge",
          index: edgeIndex,
          sourceId: from === "[*]" ? null : from,
          targetId: to === "[*]" ? null : to,
        },
        lines.length,
      );
      emittedEdges.add(edge.id);
      for (const [side, node] of [
        ["source", source],
        ["target", target],
      ] as const)
        if (node.kind === "state.terminator") {
          if (!emittedNodes.has(node.id))
            identity?.component(
              node.id,
              {
                kind: "state-terminator",
                edgeIndex,
                side,
                terminalKind: String(node.data.kind),
              },
              lines.length,
            );
          emittedNodes.add(node.id);
        }
      edgeIndex++;
    }
  };
  const emitScope = (parentId: string | null, depth: number): void => {
    const indent = "    ".repeat(depth),
      direct = children(parentId);
    // Non-root relation references overwrite parentId in the pinned parser.
    // Declare hoisted edges first so later real node/scope declarations restore
    // their exact nested membership. Edge locators follow this emitted order.
    emitEdges(parentId, depth, true);
    const regions = direct.filter(
      (node) => node.kind === "state.parallel-region",
    );
    if (regions.length) {
      if (
        !parentId ||
        byId.get(parentId)?.kind !== "state.composite-state" ||
        regions.length < 2 ||
        direct.some((node) => node.kind !== "state.parallel-region")
      )
        fail(
          "Parallel composites require at least two regions and no unassigned children.",
        );
      for (const [index, region] of regions.entries()) {
        if (index) lines.push(`${indent}--`);
        const start = lines.length + 1;
        direction(region.data.direction, depth);
        emitScope(region.id, depth);
        emittedNodes.add(region.id);
        identity?.component(
          region.id,
          { kind: "state-region", parentId: names.get(parentId)!, index },
          start,
          Math.max(start, lines.length),
        );
      }
    } else
      for (const node of direct) {
        if (node.kind === "state.terminator" || node.kind === "state.note")
          continue;
        const name = names.get(node.id)!,
          start = lines.length + 1;
        if (["state.choice", "state.fork", "state.join"].includes(node.kind))
          lines.push(`${indent}state ${name} <<${node.kind.slice(6)}>>`);
        else lines.push(`${indent}state ${quote(node.data.label)} as ${name}`);
        const nativeParent =
          parentId === null
            ? null
            : byId.get(parentId)?.kind === "state.parallel-region"
              ? null
              : names.get(parentId)!;
        // A region's native id is generated; its child locator is resolved through
        // the region locator, never guessed from the divider counter.
        identity?.component(
          node.id,
          {
            kind: "state-node",
            id: name,
            isGroup: node.kind === "state.composite-state",
            parentId: nativeParent,
          },
          start,
          lines.length,
        );
        emittedNodes.add(node.id);
        if (node.kind === "state.state") {
          if (node.data.initial !== false || node.data.final !== false)
            fail(
              "Legacy boolean terminals need explicit terminator migration.",
            );
          if (
            node.data.description !== undefined &&
            (!Array.isArray(node.data.description) ||
              node.data.description.some((text) => typeof text !== "string"))
          )
            fail("Description must be an ordered string list.");
          for (const text of (node.data.description ?? []) as readonly string[])
            lines.push(`${indent}${name} : ${inline(text)}`);
        }
        if (node.kind === "state.composite-state") {
          const parallel = children(node.id).some(
            (child) => child.kind === "state.parallel-region",
          );
          if (
            parallel &&
            node.data.direction !== undefined &&
            node.data.direction !== "TB"
          ) {
            // Pinned State docTranslator moves every statement in a divided
            // document into a region; a direction in that body cannot describe
            // the outer composite. Repeated declarations also fail to preserve
            // that direction through the official parser.
            if (
              typeof node.data.direction !== "string" ||
              !directions.has(node.data.direction)
            )
              fail("Unsupported scope direction.");
            fail(
              "Parallel composite direction must be TB to survive the pinned official parser.",
            );
          }
          lines.push(`${indent}state ${name} {`);
          // A parallel owner's default TB needs no statement. In particular,
          // never place the owner's direction in front of the first region's
          // own direction: it would be parsed as a region-local setting.
          if (!parallel) direction(node.data.direction, depth + 1);
          emitScope(node.id, depth + 1);
          lines.push(`${indent}}`);
        }
      }
    for (const node of direct.filter((node) => node.kind === "state.note")) {
      const ownerId =
        typeof node.data.targetId === "string" ? node.data.targetId : "";
      const owner = byId.get(ownerId),
        position = node.data.position,
        body = node.data.label;
      if (
        !owner ||
        owner.placement.parentId !== parentId ||
        !names.has(ownerId) ||
        owner.kind === "state.terminator" ||
        !["left of", "right of"].includes(String(position)) ||
        typeof body !== "string" ||
        /(?:^|\n)\s*end note\b/i.test(body) ||
        /\r|\u0000/.test(body) ||
        body !== body.trim()
      )
        fail("Invalid annotation binding or unrepresentable note text.");
      const start = lines.length + 1;
      lines.push(`${indent}note ${String(position)} ${names.get(ownerId)!}`);
      lines.push(...body.replace(/#/g, "#35;").split("\n"));
      lines.push(`${indent}end note`);
      identity?.component(
        node.id,
        {
          kind: "state-note",
          ownerId: names.get(ownerId)!,
          position: String(position),
        },
        start,
        lines.length,
      );
      emittedNodes.add(node.id);
    }
    emitEdges(parentId, depth, false);
  };
  emitScope(null, 1);
  if (
    emittedNodes.size !== graph.components.length ||
    emittedEdges.size !== graph.connections.length
  )
    fail("Unemitted State membership or transition owner.");
  const emitStyles = (
    name: string,
    classNames: readonly string[],
    inlineStyles: readonly string[],
  ) => {
    for (const className of classNames)
      lines.push(`class ${name} ${className}`);
    if (inlineStyles.length)
      lines.push(`style ${name} ${inlineStyles.join(",")}`);
  };
  for (const node of graph.components) {
    if (!stateStyleDataValid(node.data))
      fail("Invalid State author class or inline declaration.");
    const classNames = (node.data.classNames ?? []) as readonly string[],
      inlineStyles = (node.data.inlineStyles ?? []) as readonly string[];
    if (
      ["state.note", "state.parallel-region", "state.terminator"].includes(
        node.kind,
      )
    ) {
      if (classNames.length || inlineStyles.length)
        fail("Generated artifacts cannot be author style targets.");
    } else emitStyles(names.get(node.id)!, classNames, inlineStyles);
  }
  for (const binding of authorStyles?.unbound ?? [])
    emitStyles(binding.id, binding.classNames, binding.inlineStyles);
  return lines;
}
