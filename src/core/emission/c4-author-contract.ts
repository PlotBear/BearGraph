import {
  type GraphJsonV1,
  type JsonObject,
} from "../domain/graph-json-v1/types.js";
import { type MermaidIdentityCollector } from "./emission-identity.js";

export const C4_VIEWS = [
  "C4Context",
  "C4Container",
  "C4Component",
  "C4Dynamic",
  "C4Deployment",
] as const;

export type C4View = (typeof C4_VIEWS)[number];

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

export function c4View(graph: GraphJsonV1): C4View {
  return graph.metadata.c4View ?? "C4Context";
}

const quote = (value: unknown) =>
  '"' +
  String(value ?? "")
    .replace(/"/g, "#quot;")
    .replace(/\r?\n/g, "<br/>") +
  '"';

const alias = (id: string) => {
  if (!id || id !== id.trim() || /["#%\u0000-\u001f\u007f]/u.test(id))
    throw new TypeError("MERMAID_C4_ALIAS_UNREPRESENTABLE");
  return /^[A-Za-z0-9_-]+$/.test(id) ? id : quote(id);
};

export const normalizeC4ElementType = (type: string): string => {
  const external = type.startsWith("external_") || type.endsWith("_ext");
  const base = type
    .replace(/_ext$/, "")
    .replace(/^external_/, "")
    .replace(/^(system|container|component)db$/, "$1_db");
  return (external ? "external_" : "") + base;
};

const macro = (input: string, fallback: string): string => {
  const type = normalizeC4ElementType(input),
    normalized = type.replace(/^external_/, "");
  const names: Record<string, string> = {
    person: "Person",
    system: "System",
    container: "Container",
    component: "Component",
  };
  const base = normalized.replace(/_(db|queue)$/, ""),
    ending = normalized.endsWith("_db")
      ? "Db"
      : normalized.endsWith("_queue")
        ? "Queue"
        : "";
  if (!names[base]) return fallback;
  return (
    names[base] +
    ending +
    (type.startsWith("external_") || type.endsWith("_ext") ? "_Ext" : "")
  );
};

/** Sole emitter delegate: no parser or alternate persistent representation. */
export function emitC4GraphLines(
  graph: GraphJsonV1,
  identity?: Pick<MermaidIdentityCollector, "component" | "connection">,
): string[] {
  const lines: string[] = [c4View(graph)],
    byId = new Map(
      graph.components.map((component) => [component.id, component]),
    );
  const attributes = (data: JsonObject, keys: readonly string[]) =>
    keys.flatMap((key) =>
      data[key] === undefined ? [] : [`$${key}=${quote(data[key])}`],
    );
  const emit = (parent: string | null, depth: number) => {
    for (const component of graph.components
      .filter((item) => (item.placement.parentId ?? null) === parent)
      .sort((a, b) => a.placement.order - b.placement.order)) {
      const data = component.data,
        id = alias(component.id),
        start = lines.length + 1,
        prefix = "  ".repeat(depth);
      const boundary = component.semanticKind === "enterprise-boundary";
      if (boundary) {
        const nodeMacros: Record<string, string> = {
          node: "Deployment_Node",
          nodeL: "Node_L",
          nodeR: "Node_R",
        };
        const name =
          data.nodeType === undefined
            ? "Boundary"
            : nodeMacros[String(data.nodeType)];
        if (!name) throw new TypeError("C4_AUTHOR_NODE_TYPE_INVALID");
        const args = [id, quote(data.title), quote(data.boundaryType)];
        // Official addDeploymentNode ignores its positional sprite slot, so
        // reserve that slot even when no sprite was retained by the parser.
        if (data.nodeType !== undefined)
          args.push(quote(data.description), quote(data.sprite));
        args.push(...attributes(data, ["tags", "link"]));
        lines.push(`${prefix}${name}(${args.join(", ")}) {`);
        emit(component.id, depth + 1);
        lines.push(prefix + "}");
      } else {
        const fallback =
          component.semanticKind === "person"
            ? "Person"
            : component.semanticKind === "system-db"
              ? "SystemDb"
              : "System";
        const name = macro(String(data.c4Type ?? ""), fallback);
        const args = [id, quote(data.label)];
        if (name.startsWith("Container") || name.startsWith("Component"))
          args.push(quote(data.technology));
        args.push(
          quote(data.description),
          ...attributes(data, ["sprite", "tags", "link"]),
        );
        lines.push(`${prefix}${name}(${args.join(", ")})`);
      }
      identity?.component(
        component.id,
        { kind: "n-family-node", id: component.id, isGroup: boundary },
        start,
        lines.length,
      );
      const style = attributes(data, [
        "bgColor",
        "fontColor",
        "borderColor",
        "shadowing",
        "shape",
        "sprite",
        "legendText",
        "legendSprite",
      ]);
      if (style.length)
        lines.push(`${prefix}UpdateElementStyle(${id}, ${style.join(", ")})`);
    }
  };
  emit(null, 1);
  const relationNames: Record<string, string> = {
    rel: "Rel",
    birel: "BiRel",
    rel_u: "Rel_U",
    rel_d: "Rel_D",
    rel_l: "Rel_L",
    rel_r: "Rel_R",
    rel_b: "Rel_Back",
  };
  graph.connections.forEach((edge, index) => {
    if (
      !byId.has(edge.source.componentId) ||
      !byId.has(edge.target.componentId)
    )
      throw new TypeError("C4_AUTHOR_ENDPOINT_INVALID");
    const data = edge.data,
      a = alias(edge.source.componentId),
      b = alias(edge.target.componentId),
      name = relationNames[String(data.c4RelationType ?? "rel")];
    if (!name) throw new TypeError("C4_AUTHOR_RELATION_INVALID");
    const args = [
      a,
      b,
      quote(data.label),
      quote(data.technology),
      quote(data.description),
      ...attributes(data, ["sprite", "tags", "link"]),
    ];
    lines.push(`  ${name}(${args.join(", ")})`);
    identity?.connection(
      edge.id,
      {
        kind: "n-family-edge",
        index,
        sourceId: edge.source.componentId,
        targetId: edge.target.componentId,
      },
      lines.length,
    );
    const style = attributes(data, [
      "textColor",
      "lineColor",
      "offsetX",
      "offsetY",
    ]);
    if (style.length)
      lines.push(`  UpdateRelStyle(${a}, ${b}, ${style.join(", ")})`);
  });
  const cfg = record(graph.metadata.mermaidConfig?.value.c4);
  if (cfg.c4ShapeInRow !== undefined || cfg.c4BoundaryInRow !== undefined)
    lines.push(
      `  UpdateLayoutConfig(${quote(cfg.c4ShapeInRow ?? 4)}, ${quote(cfg.c4BoundaryInRow ?? 2)})`,
    );
  return lines;
}
