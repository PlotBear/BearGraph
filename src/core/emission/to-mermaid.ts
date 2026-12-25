import {
  type GraphJsonV1,
  type JsonValue,
} from "../domain/graph-json-v1/types.js";
import { MermaidIdentityCollector } from "./emission-identity.js";
import { TimelineEmissionCollector } from "./timeline-emission-contract.js";
import { GanttEmissionCollector } from "./gantt-emission-contract.js";
import {
  QuadrantEmissionCollector,
  assertOrdinaryQuadrantGraph,
  quadrantAxisCaptions,
  quadrantCoordinate,
} from "./quadrant-emission-contract.js";
import {
  XYChartEmissionCollector,
  assertOrdinaryXYChartGraph,
  xyChartNumber,
} from "./xychart-emission-contract.js";
import { SankeyEmissionCollector } from "./sankey-emission-contract.js";
import {
  RadarEmissionCollector,
  assertOrdinaryRadarGraph,
  radarText,
  radarNumber,
} from "./radar-emission-contract.js";
import {
  PacketEmissionCollector,
  assertOrdinaryPacketGraph,
} from "./packet-emission-contract.js";
import {
  KanbanEmissionCollector,
  assertOrdinaryKanbanGraph,
  orderedKanbanObjects,
} from "./kanban-emission-contract.js";
import {
  TreemapEmissionCollector,
  assertOrdinaryTreemapGraph,
  treemapText,
  treemapNumber,
} from "./treemap-emission-contract.js";
import {
  VennEmissionCollector,
  assertOrdinaryVennGraph,
  vennSetSourceId,
} from "./venn-emission-contract.js";
import {
  RailroadEmissionCollector,
  assertOrdinaryRailroadGraph,
} from "./railroad-emission-contract.js";
import { nativeFieldView } from "../domain/graph-json-v1/field-provenance.js";
import { validateGraphJsonV1 } from "../domain/graph-json-v1/validation.js";
import {
  flowEdgeSemanticIssues,
  flowEdgeSemantics,
} from "../domain/graph-json-v1/flow-edge-semantics.js";
import { flowResourceSource } from "./flow-resource-source.js";
import { flowAuthorPaintDeclarations } from "./flow-author-paint.js";
import { flowAuthorTypographyDeclarations } from "./flow-author-typography.js";
import {
  usecaseActorLabelEntities,
  validateUsecaseActorMetadata,
} from "../domain/usecase-actor.js";
import { emitC4GraphLines } from "./c4-author-contract.js";
import { emitStateSemanticSource } from "./state-semantic-emission.js";
import {
  erCardinalityPairFromData,
  erEndpointCardinalityPair,
} from "../domain/er-cardinalities.js";
import {
  requirementDeclarationForData,
  REQUIREMENT_RISKS,
  REQUIREMENT_VERIFY_METHODS,
  REQUIREMENT_RELATION_TYPES,
} from "../domain/requirement-types.js";
import {
  usecaseSemanticIssues,
  usecaseRelation,
} from "../domain/graph-json-v1/usecase-semantics.js";
import {
  validateSequenceActivationOwners,
  validateSequenceLifecycle,
} from "../domain/sequence-lifecycle.js";
import {
  validateSequenceAutonumber,
  sequenceNumberToken,
} from "../domain/sequence-autonumber.js";
import {
  validateSequenceFragmentSections,
  sequenceFragmentSectionKind,
} from "../domain/sequence-fragment-sections.js";
import { sequenceParticipantAlias } from "./sequence-participant-wrap.js";
import { sequenceMessageText } from "./sequence-message-wrap.js";
import { sequenceNoteSpan } from "../domain/sequence-note-span.js";
import { zenUmlStatements, parseZenUmlCall } from "./zenuml-syntax.js";
import { emitJourneySource } from "./journey-emission.js";
import {
  ganttSourceText,
  ganttTaskDependencies,
  ganttSourceDate,
  ganttSourceFixedEnd,
  ganttSourceDuration,
} from "./gantt-source-semantics.js";
import { resolveTimeline } from "../domain/timeline-semantics.js";
import { timelineSourceText } from "./timeline-source-text.js";
import { resolveMindmapShape } from "../domain/mindmap-shapes.js";
import { kanbanSourceText } from "./kanban-source-contract.js";
import { architectureEmissionStatements } from "./architecture-semantic-adapter.js";
import { assertBlockOrdinaryContract } from "./block-native-contract.js";
import {
  blockShapeMetadataIssue,
  type BlockShape,
} from "../domain/block-shapes.js";
import { packetSourceText } from "./packet-source-contract.js";
import { resolveSankeyContent } from "../domain/graph-json-v1/sankey-content.js";
import { assertSwimlanesOrdinaryContract } from "./swimlanes-native-contract.js";
import { emitStructuralFamilySource } from "./structural-emission.js";
import { isEventmodelingDataBlock } from "./eventmodeling-ast-projection.js";
import {
  validateAgentflowStyles,
  agentflowClassDeclarationGroups,
  agentflowFlowClassOrder,
} from "../domain/agentflow-styles.js";
import { agentflowLabelSource } from "./agentflow-label.js";
import { emitGitgraphSource } from "./gitgraph-emission.js";
import { MERMAID_FAMILIES_ADDED_IN_12 } from "./compatibility.js";
import { resolveDiagramTheme } from "../domain/diagram-themes.js";
import { diagramThemeMermaidConfig } from "../domain/diagram-theme-config.js";
import { sequenceEmptyLayoutCss } from "./sequence-empty-compat.js";

/**
 * GraphJson → Mermaid 反向转换。
 *
 * GraphJson 是超集：除 mermaid 语法本身外还携带样式表、固定像素布局、
 * 端口与连接几何。输出当前语义及已确认的源内原生配置；编辑器额外外观与
 * 布局不进入 Mermaid。完整原生属性保真仍按逐族审计，不由 parse 成功推定。
 *
 * 语法基准：mermaid 12.2.0 官方语法 + 本仓库 test-fixtures-locale/zh 语料。
 * 各家族头部与写法逐条对照语料，避免生成官方解析器不接受的方言。
 */

type JsonObject = Readonly<Record<string, unknown>>;

const str = (
  source: JsonObject | undefined,
  key: string,
  fallback = "",
): string => {
  const value = source?.[key];
  return typeof value === "string" ? value : fallback;
};

const num = (
  source: JsonObject | undefined,
  key: string,
  fallback = 0,
): number => {
  const value = source?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
};

const bool = (source: JsonObject | undefined, key: string): boolean =>
  source?.[key] === true;

const list = (
  source: JsonObject | undefined,
  key: string,
): readonly unknown[] => {
  const value = source?.[key];
  return Array.isArray(value) ? value : [];
};

const strings = (
  source: JsonObject | undefined,
  key: string,
): readonly string[] =>
  list(source, key).filter((item): item is string => typeof item === "string");

function objectsOf(
  component: GraphJsonV1["components"][number] | undefined,
): readonly JsonObject[] {
  const value = component?.data?.objects;
  return Array.isArray(value)
    ? value.filter(
        (item): item is JsonObject =>
          item !== null && typeof item === "object" && !Array.isArray(item),
      )
    : [];
}

const ofType = (
  objects: readonly JsonObject[],
  type: string,
): readonly JsonObject[] => objects.filter((object) => object.type === type);

const byOrder = (objects: readonly JsonObject[]): readonly JsonObject[] =>
  [...objects].sort((left, right) => num(left, "order") - num(right, "order"));

/** Mermaid 标签内不允许裸引号与换行。 */
function quote(text: string): string {
  return `"${text.replace(/"/g, "#quot;").replace(/\r?\n/g, "<br/>")}"`;
}

/** Class titles are sanitized HTML before entering canonical state. Mermaid's
 * #quot; preprocessing is safe for text, but inside an HTML attribute it
 * becomes part of an unquoted attribute value before the official sanitizer.
 * Keep HTML attribute delimiters real (single quotes) within the outer Mermaid
 * double-quoted token. This changes no text, URL, or canonical label content. */
function quoteClassTitle(text: string, preserveNewlines = false): string {
  let output = "",
    offset = 0;
  while (offset < text.length) {
    if (text[offset] !== "<" || !/^<\/?[A-Za-z]/.test(text.slice(offset))) {
      const char = text[offset++]!;
      if (!preserveNewlines && char === "\r" && text[offset] === "\n") {
        offset++;
        output += "<br/>";
      } else
        output +=
          char === '"'
            ? "#quot;"
            : char === "\n" && !preserveNewlines
              ? "<br/>"
              : char;
      continue;
    }
    let end = offset + 1,
      delimiter = "";
    for (; end < text.length; end++) {
      const char = text[end]!;
      if (delimiter) {
        if (char === delimiter) delimiter = "";
      } else if (char === '"' || char === "'") delimiter = char;
      else if (char === ">") break;
    }
    if (end === text.length) {
      output += preserveNewlines
        ? text.slice(offset).replace(/"/g, "#quot;")
        : quote(text.slice(offset)).slice(1, -1);
      break;
    }
    delimiter = "";
    for (const char of text.slice(offset, end + 1)) {
      if (delimiter) {
        if (char === delimiter) {
          output += "'";
          delimiter = "";
        } else
          output += char === "'" ? "&apos;" : char === '"' ? "&quot;" : char;
      } else if (char === '"' || char === "'") {
        delimiter = char;
        output += "'";
      } else output += char;
    }
    offset = end + 1;
  }
  return `"${output}"`;
}

/** Plain usecase labels escape HTML; <br/> is literal text, not a newline.
 * Protect entities in one pass so literal #10; cannot decode twice.
 * Markdown preserves markup and entity intent; protect only its source boundary
 * and literal Mermaid entity syntax, not HTML that the official renderer owns.
 */
function actorLabel(text: string, markdown: boolean, data: JsonObject): string {
  if (!markdown)
    return `"${text.replace(/[#"<>&`\r\n]/gu, (character) => `#${character.codePointAt(0)};`)}"`;
  const entities = new Map(
    usecaseActorLabelEntities(data).map((entity) => [entity.offset, entity]),
  );
  let encoded = "";
  for (let index = 0; index < text.length;) {
    const entity = entities.get(index);
    if (entity) {
      encoded += `#${entity.code};`;
      index += String.fromCodePoint(Number(entity.code)).length;
      continue;
    }
    const character = text[index]!;
    encoded +=
      character === "#" && /^#\w+;/.test(text.slice(index))
        ? "#35;"
        : character === '"' && text[index - 1] === "`"
          ? "#34;"
          : character;
    index++;
  }
  return `"\`${encoded}\`"`;
}

function inline(text: string): string {
  return text.replace(/\r?\n/g, "<br/>");
}

/** 标识符白名单：mermaid 的 id/别名只保证 [A-Za-z0-9_-] 安全。 */
function ident(raw: string, fallback: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
  const base = cleaned === "" ? fallback : cleaned;
  return /^[0-9]/.test(base) ? `n${base}` : base;
}

function uniqueId(used: Set<string>, raw: string, fallback: string): string {
  const base = ident(raw, fallback);
  let candidate = base;
  let index = 2;
  while (used.has(candidate)) candidate = `${base}_${index++}`;
  used.add(candidate);
  return candidate;
}

const indent = (depth: number): string => "  ".repeat(depth);

/**
 * 语法模式。
 *
 * - `universal`（默认）：只输出 mermaid 11.x 也能解析的写法。architecture /
 *   quadrant 的 lexer 在 11.x 只吃 ASCII 标签，这里用 id 顶替标签、原文留在
 *   `%%` 注释里，保证「复制到任何 mermaid 环境都能渲染」。
 * - `latest`：保留 12.x 才支持的写法（中文标签原样输出，可读性最好）。
 */
export type MermaidSyntaxMode = "universal" | "latest";

export interface MermaidEmitOptions {
  readonly syntax?: MermaidSyntaxMode;
  /** Runtime appearance defaults on; editable source keeps only accepted author config. */
  readonly includeDiagramTheme?: boolean;
}

interface EmitContext {
  readonly sequenceLayoutEvents?: number[];
  readonly syntax: MermaidSyntaxMode;
  readonly identity?: MermaidIdentityCollector;
  readonly timeline?: TimelineEmissionCollector;
  readonly kanban?: KanbanEmissionCollector;
  readonly venn?: VennEmissionCollector;
  readonly railroad?: RailroadEmissionCollector;
  readonly quadrant?: QuadrantEmissionCollector;
  readonly sankey?: SankeyEmissionCollector;
  readonly gantt?: GanttEmissionCollector;
  readonly xychart?: XYChartEmissionCollector;
  readonly radar?: RadarEmissionCollector;
  readonly packet?: PacketEmissionCollector;
  readonly treemap?: TreemapEmissionCollector;
}

type Emitter = (
  graph: GraphJsonV1,
  root: GraphJsonV1["components"][number] | undefined,
  context: EmitContext,
) => string[];

/** mermaid 11.x 的 architecture / quadrant 标签只接受 ASCII。 */
const NON_ASCII_LABEL = /[^\u0000-\u007F]/;

const EMITTERS: Readonly<Record<string, Emitter>> = {
  flowchart(graph, root, context) {
    const authorStyles = graph.metadata.flowchartStyles;
    const edgeBindings = new Map(
      (authorStyles?.connections ?? []).map((binding) => [
        binding.connectionId,
        binding,
      ]),
    );
    for (const binding of edgeBindings.values())
      if (
        binding.classes.some(
          (name) =>
            authorStyles?.classes.find((entry) => entry.name === name)
              ?.typography,
        )
      ) {
        throw new Error("FLOWCHART_EDGE_AUTHOR_TYPOGRAPHY_UNSUPPORTED");
      }
    const nodes = graph.components.filter(
      (component) =>
        typeof component.data?.label === "string" ||
        component.kind === "flowchart.node",
    );
    // The importer persists native direction in component.layout, not metadata.
    const declared = root?.layout.direction;
    const direction =
      typeof declared === "string" &&
      ["TB", "TD", "BT", "LR", "RL"].includes(declared)
        ? declared
        : "TD";
    const edgeIssues = flowEdgeSemanticIssues(graph);
    if (edgeIssues.length) throw new Error(edgeIssues[0]!.message);
    // Reserve explicit edge aliases before choosing node aliases. An edge's
    // metadata statement must never accidentally bind to an emitted node.
    const used = new Set(
      graph.connections
        .map((edge) => flowEdgeSemantics(edge.data).sourceId)
        .filter((id): id is string => id !== undefined),
    );
    const idOf = new Map(
      nodes.map((node) => [node.id, uniqueId(used, node.id, "node")]),
    );
    const lines = [`flowchart ${direction}`];
    const emitted = new Set<string>();
    const emitChildren = (parentId: string | null, depth: number): void => {
      const children = nodes
        .filter((node) => (node.placement.parentId ?? null) === parentId)
        .sort((left, right) => left.placement.order - right.placement.order);
      for (const node of children) {
        if (emitted.has(node.id))
          throw new Error("FLOWCHART_COMPONENT_HIERARCHY_INVALID");
        emitted.add(node.id);
        const data = (node.data ?? {}) as JsonObject;
        const id = idOf.get(node.id)!;
        const label = str(data, "label");
        const lineStart = lines.length + 1;
        if (node.kind === "flowchart.subgraph") {
          lines.push(`${indent(depth)}subgraph ${id}[${quote(label)}]`);
          if (data.direction !== undefined) {
            if (!["TB", "BT", "LR", "RL"].includes(String(data.direction)))
              throw new Error("FLOWCHART_SUBGRAPH_DIRECTION_INVALID");
            lines.push(`${indent(depth + 1)}direction ${data.direction}`);
          }
          emitChildren(node.id, depth + 1);
          lines.push(`${indent(depth)}end`);
        } else {
          if (
            Object.hasOwn(data, "labelType") &&
            data.labelType !== "text" &&
            data.labelType !== "markdown"
          )
            throw new Error("FLOWCHART_LABEL_TYPE_INVALID");
          const resource = flowResourceSource(data, quote);
          if (resource && node.layout.nodeShape !== data.shape)
            throw new Error("FLOW_RESOURCE_SHAPE_MIRROR_INVALID");
          lines.push(
            `${indent(depth)}${id}${resource ?? flowShape(typeof node.layout.nodeShape === "string" ? node.layout.nodeShape : str(data, "shape", "rect"), label, data.labelType === "markdown")}`,
          );
        }
        context.identity?.component(
          node.id,
          {
            kind: "flow-node",
            id,
            isGroup: node.kind === "flowchart.subgraph",
          },
          lineStart,
          lines.length,
        );
      }
    };
    emitChildren(null, 2);
    if (emitted.size !== nodes.length)
      throw new Error("FLOWCHART_COMPONENT_HIERARCHY_INVALID");
    if (authorStyles)
      for (const entry of authorStyles.classes) {
        const declarations = [
          ...flowAuthorPaintDeclarations(entry.paint),
          ...flowAuthorTypographyDeclarations(entry.typography),
        ];
        lines.push(
          `    classDef ${entry.name}${declarations.length ? " " + declarations.join(",") : ""}`,
        );
      }
    for (const node of nodes) {
      const binding = authorStyles?.nodes.find(
        (entry) => entry.componentId === node.id,
      );
      if (binding)
        for (const name of binding.classes)
          lines.push(`    class ${idOf.get(node.id)!} ${name}`);
      const declarations = [
        ...flowAuthorPaintDeclarations(binding?.inline ?? node.style),
        ...flowAuthorTypographyDeclarations(binding?.inlineTypography),
      ];
      if (declarations.length)
        lines.push(`    style ${idOf.get(node.id)!} ${declarations.join(",")}`);
    }
    for (const [index, connection] of graph.connections.entries()) {
      const data = (connection.data ?? {}) as JsonObject;
      const attributes = flowEdgeSemantics(connection.data);
      const arrow = flowArrow(
        str(data, "lineType", "normal"),
        str(data, "endMarker", "arrow_point"),
        str(data, "startMarker", "none"),
        attributes.minlen,
      );
      const label = str(data, "label");
      const properties = [
        ...(attributes.curve === undefined
          ? []
          : [`curve: ${JSON.stringify(attributes.curve)}`]),
        ...(attributes.animate === undefined
          ? []
          : [`animate: ${attributes.animate}`]),
        ...(attributes.animation === undefined
          ? []
          : [`animation: ${attributes.animation}`]),
      ];
      const binding = edgeBindings.get(connection.id);
      const edgeId =
        attributes.sourceId ??
        (properties.length || binding?.classes.length
          ? uniqueId(used, connection.id, "edge")
          : undefined);
      const caption =
        attributes.labelType === "markdown"
          ? actorLabel(label, true, data)
          : inline(label);
      lines.push(
        `    ${idOf.get(connection.source.componentId) ?? connection.source.componentId} ${edgeId === undefined ? "" : edgeId + "@"}${arrow}${label === "" ? "" : `|${caption}|`} ${idOf.get(connection.target.componentId) ?? connection.target.componentId}`,
      );
      context.identity?.connection(
        connection.id,
        {
          kind: "flow-edge",
          index,
          sourceId:
            idOf.get(connection.source.componentId) ??
            connection.source.componentId,
          targetId:
            idOf.get(connection.target.componentId) ??
            connection.target.componentId,
        },
        lines.length,
      );
      if (properties.length)
        lines.push(`    ${edgeId}@{ ${properties.join(", ")} }`);
      if (binding)
        for (const name of binding.classes)
          lines.push(`    class ${edgeId} ${name}`);
    }
    if (authorStyles?.edgeDefaults) {
      const declarations = flowAuthorPaintDeclarations(
        authorStyles.edgeDefaults.paint,
      );
      if (!declarations.length)
        throw new Error("FLOWCHART_EDGE_AUTHOR_PAINT_EMPTY");
      lines.push(`    linkStyle default ${declarations.join(",")}`);
    }
    for (const [index, connection] of graph.connections.entries()) {
      const style = edgeBindings.get(connection.id)?.linkStyle;
      if (style !== undefined) {
        const declarations = flowAuthorPaintDeclarations(style);
        if (!declarations.length)
          throw new Error("FLOWCHART_EDGE_AUTHOR_PAINT_EMPTY");
        lines.push(`    linkStyle ${index} ${declarations.join(",")}`);
      }
    }
    return lines;
  },

  c4(graph, _root, context) {
    return emitC4GraphLines(graph, context.identity);
  },

  class(graph, _root, context) {
    const lines = ["classDiagram"];
    // Unlike a source line array, labels may contain actual LF characters.
    let physicalLine = 2;
    const append = (line: string): void => {
      lines.push(line);
      physicalLine += line.split("\n").length;
    };
    const nextLine = (): number => physicalLine;
    const members = new Map<
      string,
      {
        attributes: { text: string; object: JsonObject }[];
        methods: { text: string; object: JsonObject }[];
      }
    >();
    const classId = new Map<string, string>();
    const classLabels = new Map<string, string>();
    const classGenericTypes = new Map<string, string>();
    const componentsById = new Map(
      graph.components.map((component) => [component.id, component] as const),
    );
    const classToken = (id: string): string => {
      if (/[`\r\n]/.test(id))
        throw new Error(
          "MERMAID_CLASS_IDENTIFIER: class IDs cannot contain backticks or line breaks",
        );
      // Pinned Class lexer keywords are valid quoted IDs but not bare references.
      const keyword =
        /^(?:classDiagram(?:-v2)?|class|classDef|style|cssClass|namespace|note|click|link|callback|href|_self|_blank|_parent|_top|accTitle|accDescr|default|direction)$/.test(
          id,
        );
      return /^[\p{L}\p{N}_]+$/u.test(id) && !keyword ? id : "`" + id + "`";
    };
    const interfaces = new Map(
      graph.components
        .filter((component) => component.kind === "class.interface")
        .map((component) => [component.id, component] as const),
    );
    const interfaceToken = new Map<string, string>();
    for (const component of interfaces.values()) {
      const label = component.data.label;
      if (
        typeof label !== "string" ||
        label.length === 0 ||
        /[`\r]/.test(label)
      ) {
        throw new Error(
          "MERMAID_CLASS_INTERFACE_LABEL: interface labels must be nonempty and representable by the official lexer",
        );
      }
      if (component.placement.parentId != null)
        throw new Error(
          "MERMAID_CLASS_INTERFACE_PARENT: official interface endpoints have root placement",
        );
      // Unlike ordinary class IDs, official interface operands accept actual
      // LF characters inside their backtick label token.
      interfaceToken.set(
        component.id,
        label.includes("\n") ? "`" + label + "`" : classToken(label),
      );
      const attached = graph.connections.filter(
        (connection) =>
          connection.source.componentId === component.id ||
          connection.target.componentId === component.id,
      );
      if (attached.length !== 1)
        throw new Error(
          "MERMAID_CLASS_INTERFACE_RELATION: each interface requires exactly one exclusive relationship",
        );
    }
    for (const connection of graph.connections) {
      const data = (connection.data ?? {}) as JsonObject;
      const fromInterface = interfaces.has(connection.source.componentId);
      const toInterface = interfaces.has(connection.target.componentId);
      const start = str(data, "markerStart");
      const end = str(data, "markerEnd");
      const eligibleStart = start === "lollipop" && end === "none";
      const eligibleEnd = end === "lollipop" && start === "none";
      if (!fromInterface && !toInterface && !eligibleStart && !eligibleEnd)
        continue;
      const owner = componentsById.get(
        fromInterface
          ? connection.target.componentId
          : connection.source.componentId,
      );
      if (
        fromInterface === toInterface ||
        eligibleStart !== fromInterface ||
        eligibleEnd !== toInterface ||
        owner?.kind !== "class.class" ||
        connection.ownerId != null ||
        str(data, "type", connection.semanticKind ?? "") !== "association" ||
        bool(data, "reversed") ||
        str(data, "sourceId") !== connection.source.componentId ||
        str(data, "targetId") !== connection.target.componentId ||
        connection.source.portId !==
          (fromInterface ? "interface-out" : "class-out") ||
        connection.target.portId !==
          (toInterface ? "interface-in" : "class-in") ||
        (fromInterface && connection.source.objectId !== undefined) ||
        (toInterface && connection.target.objectId !== undefined)
      ) {
        throw new Error(
          "MERMAID_CLASS_INTERFACE_ENDPOINT: interface marker, class owner, relationship roles and ports must agree",
        );
      }
    }
    const visibility = (value: string): string =>
      value === ""
        ? ""
        : ((
            {
              public: "+",
              private: "-",
              protected: "#",
              package: "~",
            } as Record<string, string>
          )[value] ?? "+");
    for (const component of graph.components) {
      if (
        component.kind === "class.note" ||
        component.kind === "class.namespace" ||
        component.kind === "class.interface"
      )
        continue;
      const objects = objectsOf(component);
      for (const object of ofType(objects, "class")) {
        const key = component.id;
        classLabels.set(key, str(object, "label", key));
        classId.set(key, classToken(key));
        const genericType = str(object, "genericType");
        if (genericType.length > 0) {
          if (/[~\r\n]/.test(genericType))
            throw new Error(
              "MERMAID_CLASS_GENERIC: generic type cannot contain delimiters or line breaks",
            );
          classGenericTypes.set(key, genericType);
        }
        if (!members.has(key))
          members.set(key, { attributes: [], methods: [] });
      }
      const owner = component.id;
      if (!classId.has(owner)) classId.set(owner, classToken(owner));
      if (!members.has(owner))
        members.set(owner, { attributes: [], methods: [] });
      for (const object of byOrder(objects)) {
        if (object.type === "attribute") {
          if (bool(object, "abstract") && bool(object, "static"))
            throw new Error(
              "MERMAID_CLASS_ATTRIBUTE_CLASSIFIER: an attribute cannot be both abstract and static",
            );
          const classifier = bool(object, "abstract")
            ? "*"
            : bool(object, "static")
              ? "$"
              : "";
          const dataType = str(object, "dataType");
          members
            .get(owner)!
            .attributes.push({
              text: `${visibility(str(object, "visibility"))}${dataType === "" ? "" : `${dataType} `}${str(object, "name")}${classifier}`,
              object,
            });
        } else if (object.type === "method") {
          if (bool(object, "abstract") && bool(object, "static"))
            throw new Error(
              "MERMAID_CLASS_METHOD_CLASSIFIER: a method cannot be both abstract and static",
            );
          const classifier = bool(object, "abstract")
            ? "*"
            : bool(object, "static")
              ? "$"
              : "";
          members
            .get(owner)!
            .methods.push({
              text: `${visibility(str(object, "visibility"))}${str(object, "name")}${str(object, "returnType") === "" ? "" : ` ${str(object, "returnType")}`}${classifier}`.trim(),
              object,
            });
        }
      }
    }
    const classDeclaration = (name: string): string => {
      const label = classLabels.get(name) ?? name;
      const genericType = classGenericTypes.get(name);
      return `class ${classId.get(name)!}${genericType === undefined ? "" : `~${genericType}~`}${label === name ? "" : `[${quoteClassTitle(label)}]`}`;
    };
    const childrenOf = (parentId: string | null) =>
      graph.components
        .filter(
          (component) => (component.placement.parentId ?? null) === parentId,
        )
        .sort((left, right) => left.placement.order - right.placement.order);
    const namespaceName = (
      component: GraphJsonV1["components"][number],
    ): string =>
      str(
        component.data as JsonObject,
        "namespaceId",
        str(component.data as JsonObject, "label", component.id),
      );
    const namespaceId = (componentId: string | null): string | null => {
      if (componentId === null) return null;
      const names: string[] = [],
        seen = new Set<string>();
      let current: string | null = componentId;
      while (current !== null) {
        const component = componentsById.get(current);
        if (
          !component ||
          component.kind !== "class.namespace" ||
          seen.has(current)
        )
          throw new Error(
            "MERMAID_CLASS_NAMESPACE_IDENTITY: invalid namespace ancestry",
          );
        seen.add(current);
        names.unshift(namespaceName(component));
        current = component.placement.parentId ?? null;
      }
      return names.join(".");
    };
    const namespaceAlias = (
      component: GraphJsonV1["components"][number],
    ): string => {
      const label = str(component.data as JsonObject, "label", component.id);
      return label === namespaceName(component) ? "" : `[${quote(label)}]`;
    };
    const emptyNamespaceLeaves = new Set(
      graph.components
        .filter(
          (component) =>
            component.kind === "class.namespace" &&
            childrenOf(component.id).length === 0,
        )
        .map((component) => component.id),
    );
    const orderedClasses = graph.components
      .filter((component) => members.has(component.id))
      .sort((left, right) => left.placement.order - right.placement.order);
    const witness =
      emptyNamespaceLeaves.size === 0
        ? undefined
        : orderedClasses.find(
            (component) =>
              component.placement.parentId != null &&
              componentsById.get(component.placement.parentId)?.kind ===
                "class.namespace",
          );
    if (emptyNamespaceLeaves.size > 0 && !witness) {
      throw new Error(
        "MERMAID_CLASS_EMPTY_NAMESPACE_UNREPRESENTABLE: an empty namespace requires a real class whose final owner is a namespace",
      );
    }
    // Official grammar rejects {}, but repeated declarations can leave a
    // namespace without final children. Declare existing classes first so the
    // witness cannot change class insertion order or erase its initial generic.
    if (witness)
      for (const component of orderedClasses)
        append(`${indent(2)}${classDeclaration(component.id)}`);
    let noteOrdinal = 0;
    const emitClass = (name: string, depth: number): void => {
      const body = members.get(name);
      if (!body)
        throw new Error(
          'MERMAID_CLASS_COMPONENT: missing class body for "' + name + '"',
        );
      const pad = indent(depth);
      const classStart = nextLine();
      append(`${pad}${classDeclaration(name)} {`);
      const component = componentsById.get(name);
      if (!component)
        throw new Error(
          'MERMAID_CLASS_COMPONENT: missing component for "' + name + '"',
        );
      const objects = objectsOf(component);
      const annotations = ofType(byOrder(objects), "abstract-stereotype").map(
        (object) => ({
          text: str(object, "text"),
          object: object as JsonObject | undefined,
        }),
      );
      if (
        ofType(objects, "class").some((object) => bool(object, "abstract")) &&
        !annotations.some((annotation) => annotation.text === "abstract")
      )
        annotations.unshift({ text: "abstract", object: undefined });
      const counts = { members: 0, methods: 0, annotations: 0 };
      const emitMember = (text: string, object?: JsonObject): void => {
        const start = nextLine();
        append(`${indent(depth + 2)}${text}`);
        // The official parser classifies the final statement, not its source
        // canonical type. Duplicate display text is intentionally irrelevant.
        const trimmed = text.trim();
        const collection =
          trimmed.startsWith("<<") && trimmed.endsWith(">>")
            ? "annotations"
            : trimmed.indexOf(")") > 0
              ? "methods"
              : trimmed
                ? "members"
                : undefined;
        if (collection) {
          const index = counts[collection]++;
          if (object)
            context.identity?.object(
              name,
              String(object.id),
              { kind: "class-member", classId: name, collection, index },
              start,
              nextLine() - 1,
            );
        }
      };
      for (const { text: annotation, object } of annotations) {
        if (/[\r\n]|>>/.test(annotation))
          throw new Error(
            "MERMAID_CLASS_ANNOTATION: annotation contains a terminator or line break",
          );
        emitMember(`<<${annotation}>>`, object);
      }
      for (const attribute of body.attributes)
        emitMember(attribute.text, attribute.object);
      for (const method of body.methods) emitMember(method.text, method.object);
      append(`${pad}}`);
      const classEnd = nextLine() - 1;
      context.identity?.component(
        name,
        {
          kind: "class-node",
          nodeKind: "class",
          id: name,
          parentId: namespaceId(component.placement.parentId ?? null),
        },
        classStart,
        classEnd,
      );
      for (const object of ofType(objects, "class"))
        context.identity?.object(
          name,
          String(object.id),
          { kind: "class-object", classId: name },
          classStart,
          classEnd,
        );
      for (const note of ofType(objects, "note"))
        emitNote(
          str(note, "classId"),
          str(note, "text"),
          depth,
          component,
          String(note.id),
        );
    };
    const emitNote = (
      ownerId: string,
      text: string,
      depth: number,
      component: GraphJsonV1["components"][number],
      objectId?: string,
    ): void => {
      const start = nextLine(),
        ordinal = noteOrdinal++;
      append(
        `${indent(depth)}note${ownerId === "" ? "" : ` for ${classId.get(ownerId) ?? classToken(ownerId)}`} ${quote(text)}`,
      );
      const locator = {
        kind: "class-node" as const,
        nodeKind: "note" as const,
        id: `note${ordinal}`,
        parentId: namespaceId(component.placement.parentId ?? null),
        ordinal,
        ...(ownerId === "" ? {} : { ownerId }),
      };
      if (objectId === undefined) {
        context.identity?.component(
          component.id,
          locator,
          start,
          nextLine() - 1,
        );
        for (const connection of graph.connections) {
          const from = connection.source.componentId,
            to = connection.target.componentId;
          if (
            ownerId !== "" &&
            ((from === component.id && to === ownerId) ||
              (to === component.id && from === ownerId))
          ) {
            context.identity?.connection(
              connection.id,
              {
                kind: "class-note-edge",
                noteIndex: ordinal,
                sourceId: `note${ordinal}`,
                targetId: ownerId,
              },
              start,
              nextLine() - 1,
            );
          }
        }
      } else
        context.identity?.object(
          component.id,
          objectId,
          locator,
          start,
          nextLine() - 1,
        );
    };
    const emitComponents = (parentId: string | null, depth: number): void => {
      for (const component of childrenOf(parentId)) {
        if (component.kind === "class.interface") continue;
        if (component.kind === "class.namespace") {
          const start = nextLine();
          append(
            `${indent(depth)}namespace ${classToken(namespaceName(component))}${namespaceAlias(component)} {`,
          );
          if (emptyNamespaceLeaves.has(component.id))
            append(`${indent(depth + 1)}class ${classId.get(witness!.id)!}`);
          else emitComponents(component.id, depth + 1);
          append(`${indent(depth)}}`);
          context.identity?.component(
            component.id,
            {
              kind: "class-node",
              nodeKind: "namespace",
              id: namespaceId(component.id)!,
              parentId: namespaceId(component.placement.parentId ?? null),
            },
            start,
            nextLine() - 1,
          );
        } else if (component.kind === "class.note") {
          emitNote(
            str(component.data as JsonObject, "classId"),
            str(component.data as JsonObject, "text"),
            depth,
            component,
          );
        } else {
          emitClass(component.id, depth);
        }
      }
    };
    emitComponents(null, 2);
    if (witness) {
      // Closing a namespace reassigns its declared classes. Restore the one
      // witness after every enclosing block has closed, without repeating any
      // members, annotations, notes or relationships.
      const chain: GraphJsonV1["components"][number][] = [];
      const visited = new Set<string>();
      let parentId = witness.placement.parentId;
      while (parentId != null) {
        const parent = componentsById.get(parentId);
        if (
          !parent ||
          parent.kind !== "class.namespace" ||
          visited.has(parentId)
        )
          throw new Error(
            "MERMAID_CLASS_EMPTY_NAMESPACE_UNREPRESENTABLE: invalid witness ancestry",
          );
        visited.add(parentId);
        chain.unshift(parent);
        parentId = parent.placement.parentId;
      }
      const owner = chain[chain.length - 1]!;
      append(
        `${indent(2)}namespace ${classToken(chain.map(namespaceName).join("."))}${namespaceAlias(owner)} {`,
      );
      append(`${indent(3)}class ${classId.get(witness.id)!}`);
      append(`${indent(2)}}`);
    }
    const notes = graph.components.filter(
      (component) => component.kind === "class.note",
    );
    const noteIds = new Set(notes.map((note) => note.id));
    const relationDefaults: Record<string, readonly [string, string, string]> =
      {
        inheritance: ["none", "open", "solid"],
        composition: ["diamond", "none", "solid"],
        aggregation: ["circle", "none", "solid"],
        association: ["none", "none", "solid"],
        dependency: ["none", "classic", "dashed"],
        realization: ["none", "open", "dashed"],
      };
    const startTokens: Record<string, string> = {
      none: "",
      classic: "<",
      open: "<|",
      diamond: "*",
      circle: "o",
      lollipop: "()",
    };
    const endTokens: Record<string, string> = {
      none: "",
      classic: ">",
      open: "|>",
      diamond: "*",
      circle: "o",
      lollipop: "()",
    };
    let relationIndex = 0,
      interfaceOrdinal = 0;
    for (const connection of graph.connections) {
      const data = (connection.data ?? {}) as JsonObject;
      if (
        noteIds.has(connection.source.componentId) ||
        noteIds.has(connection.target.componentId)
      )
        continue;
      const defaults =
        relationDefaults[
          str(data, "type", connection.semanticKind ?? "association")
        ];
      if (!defaults)
        throw new Error("MERMAID_CLASS_RELATION: unsupported relation type");
      // Stored markers and captions refer to written source/target order, not semantic role order.
      const reversed = bool(data, "reversed");
      const start =
        startTokens[str(data, "markerStart", defaults[reversed ? 1 : 0])];
      const end = endTokens[str(data, "markerEnd", defaults[reversed ? 0 : 1])];
      const line = str(data, "lineType", defaults[2]);
      if (
        start === undefined ||
        end === undefined ||
        (line !== "solid" && line !== "dashed")
      ) {
        throw new Error(
          "MERMAID_CLASS_RELATION: unsupported endpoint marker or line type",
        );
      }
      const from =
        interfaceToken.get(connection.source.componentId) ??
        classId.get(connection.source.componentId) ??
        classToken(connection.source.componentId);
      const to =
        interfaceToken.get(connection.target.componentId) ??
        classId.get(connection.target.componentId) ??
        classToken(connection.target.componentId);
      const sourceCardinality = str(data, "sourceCardinality");
      const targetCardinality = str(data, "targetCardinality");
      const label = str(data, "label");
      const arrow = start + (line === "dashed" ? ".." : "--") + end;
      const sourceLine = nextLine();
      append(
        `    ${from}${sourceCardinality === "" ? "" : " " + quote(sourceCardinality)} ${arrow}${targetCardinality === "" ? "" : " " + quote(targetCardinality)} ${to}${label === "" ? "" : " : " + inline(label)}`,
      );
      let sourceId = connection.source.componentId,
        targetId = connection.target.componentId;
      for (const id of [sourceId, targetId])
        if (interfaces.has(id)) {
          const ordinal = interfaceOrdinal++,
            nativeId = `interface${ordinal}`,
            ownerId = id === sourceId ? targetId : sourceId;
          context.identity?.component(
            id,
            {
              kind: "class-node",
              nodeKind: "interface",
              id: nativeId,
              parentId: null,
              ordinal,
              ownerId,
            },
            sourceLine,
            nextLine() - 1,
          );
          if (id === sourceId) sourceId = nativeId;
          else targetId = nativeId;
        }
      context.identity?.connection(
        connection.id,
        { kind: "class-relation", index: relationIndex++, sourceId, targetId },
        sourceLine,
        nextLine() - 1,
      );
    }
    return lines;
  },

  state(graph, _root, context) {
    return emitStateSemanticSource(graph, context.identity);
  },
  er(graph, _root, context) {
    const lines = ["erDiagram"];
    const declared = graph.components
      .map((component) => component.layout.direction)
      .find((value) => value !== undefined);
    const direction = declared === "TD" ? "TB" : (declared ?? "TB");
    if (
      typeof direction !== "string" ||
      !["TB", "BT", "LR", "RL"].includes(direction)
    ) {
      throw new Error(
        "MERMAID_ER_DIRECTION_UNREPRESENTABLE: unsupported ER direction",
      );
    }
    // TB is the official default; keep existing default-source output stable.
    if (direction !== "TB") lines.push(`    direction ${direction}`);
    // Match the pinned ER ENTITY_NAME boundary. Label quoting would rewrite
    // quotes/newlines, and entity preprocessing would rewrite literal #name;.
    // Reject unrepresentable identities instead of silently changing their name.
    const emitId = (name: string): string => {
      if (
        !/^[^"%\r\n\v\b\\]+$/u.test(name) ||
        /#\w+;/.test(name) ||
        /direction\s+(?:TB|BT|RL|LR)/i.test(name)
      ) {
        throw new Error(
          "MERMAID_ER_IDENTIFIER_UNREPRESENTABLE: entity name cannot round-trip through the pinned lexer",
        );
      }
      const bare =
        /^(?:[^\x00-\x7F]|[A-Za-z_*-])(?:[^\x00-\x7F]|\w|-|\*)*$|^\d+(?:\.\d+)?$/u.test(
          name,
        );
      const reserved =
        /^(?:erDiagram|style|classDef|class|subgraph|end|one|many|to)\b|^u(?=[.\-|])|^--/i.test(
          name,
        );
      // INITIAL's ONLY_ONE lookaheads precede ENTITY_ONE and use \s+,
      // so even a following declaration on the next line can retokenize 1.
      return bare && !reserved && name !== "1" ? name : `"${name}"`;
    };
    const entityName = new Map<string, string>();
    const entityRawName = new Map<string, string>();
    for (const component of graph.components) {
      const rawName = str(
        (component.data ?? {}) as JsonObject,
        "label",
        component.id,
      );
      const name = emitId(rawName);
      entityRawName.set(component.id, rawName);
      const lineStart = lines.length + 1;
      entityName.set(component.id, name);
      const attributes = ofType(objectsOf(component), "attribute");
      if (attributes.length === 0) {
        lines.push(`    ${name}`);
      } else {
        lines.push(`    ${name} {`);
        for (const [index, attribute] of attributes.entries()) {
          const type = str(attribute, "dataType", "string");
          const field = str(attribute, "name");
          const keys = [
            bool(attribute, "primaryKey") ? "PK" : "",
            bool(attribute, "foreignKey") ? "FK" : "",
            bool(attribute, "uniqueKey") ? "UK" : "",
          ]
            .filter(Boolean)
            .join(",");
          const comment = str(attribute, "comment");
          lines.push(
            `        ${type} ${field}${keys === "" ? "" : ` ${keys}`}${comment === "" ? "" : ` ${quote(comment)}`}`,
          );
          if (typeof attribute.id === "string")
            context.identity?.object(
              component.id,
              attribute.id,
              { kind: "er-attribute", entityName: rawName, index },
              lines.length,
            );
        }
        lines.push("    }");
      }
      context.identity?.component(
        component.id,
        { kind: "er-entity", entityName: rawName },
        lineStart,
        lines.length,
      );
      for (const object of objectsOf(component)) {
        if (typeof object.id !== "string") continue;
        if (
          object.type === "entity" &&
          str(object, "label", rawName) === rawName
        )
          context.identity?.object(
            component.id,
            object.id,
            { kind: "er-entity-object", entityName: rawName },
            lineStart,
          );
        else if (
          object.type === "key-constraint" &&
          Array.isArray(object.attributeIds) &&
          object.attributeIds.length
        ) {
          const indexes = object.attributeIds.map((id) =>
            attributes.findIndex((attribute) => attribute.id === id),
          );
          if (
            indexes.every((index) => index >= 0) &&
            new Set(indexes).size === indexes.length &&
            indexes.every(
              (index) =>
                bool(attributes[index]!, "primaryKey") ||
                bool(attributes[index]!, "foreignKey") ||
                bool(attributes[index]!, "uniqueKey"),
            )
          ) {
            context.identity?.object(
              component.id,
              object.id,
              {
                kind: "er-key-constraint",
                entityName: rawName,
                attributeIndexes: Object.freeze(indexes),
              },
              lineStart + 1 + Math.min(...indexes),
              lineStart + 1 + Math.max(...indexes),
            );
          }
        }
      }
    }
    for (const [index, connection] of graph.connections.entries()) {
      const data = (connection.data ?? {}) as JsonObject;
      const pair =
        erCardinalityPairFromData(data) ??
        (data.sourceCardinality === undefined &&
        data.targetCardinality === undefined &&
        data.cardinality === undefined
          ? erEndpointCardinalityPair("one", "zero-or-many")
          : undefined);
      if (pair === undefined) {
        throw new Error(
          `MERMAID_ER_CARDINALITY_UNREPRESENTABLE: relationship ${connection.id} contains unsupported or incomplete endpoint cardinality`,
        );
      }
      const source = pair.sourceToken;
      const target = pair.targetToken;
      const dashed =
        str(data, "kind", "IDENTIFYING").toUpperCase().replaceAll("_", "-") ===
        "NON-IDENTIFYING"
          ? ".."
          : "--";
      const label = str(data, "label");
      lines.push(
        `    ${entityName.get(connection.source.componentId) ?? emitId(connection.source.componentId)} ${source}${dashed}${target} ${entityName.get(connection.target.componentId) ?? emitId(connection.target.componentId)} : ${quote(label)}`,
      );
      context.identity?.connection(
        connection.id,
        {
          kind: "er-relation",
          index,
          sourceName:
            entityRawName.get(connection.source.componentId) ??
            connection.source.componentId,
          targetName:
            entityRawName.get(connection.target.componentId) ??
            connection.target.componentId,
        },
        lines.length,
      );
    }
    // Mermaid 12.2.0 encodeEntities applies these case-sensitive rewrites
    // before ER tokenization, including inside quotes and across endpoint IDs.
    // Quoting cannot preserve a semicolon removed from the completed source.
    const emitted = lines.join("\n");
    if (/style.*:\S*#.*;/.test(emitted) || /classDef.*:\S*#.*;/.test(emitted)) {
      throw new Error(
        "MERMAID_ER_IDENTIFIER_UNREPRESENTABLE: emitted ER text is rewritten by pinned preprocessing",
      );
    }
    return lines;
  },

  requirement(graph, _root, context) {
    const lines = ["requirementDiagram"];
    const carrier =
      graph.components.find(
        (component) => component.placement.parentId == null,
      ) ?? graph.components[0];
    const direction = carrier?.layout.direction;
    if (direction !== undefined) {
      if (
        typeof direction !== "string" ||
        !["TB", "TD", "BT", "LR", "RL"].includes(direction)
      )
        throw new TypeError("MERMAID_REQUIREMENT_DIRECTION_INVALID");
      lines.push(`    direction ${direction === "TD" ? "TB" : direction}`);
    }
    const used = new Set<string>(),
      idOf = new Map<string, string>();
    let relationIndex = 0;
    const nameToken = (name: string) =>
      /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? name : quote(name);
    for (const component of graph.components) {
      const data = component.data as JsonObject,
        name = str(data, "label");
      // Requirement's name is BOTH its display name and source identity. The
      // grammar accepts quoted names; sanitizing/suffixing changes business data.
      if (!name || used.has(name))
        throw new TypeError("MERMAID_REQUIREMENT_NAME_INVALID");
      used.add(name);
      idOf.set(component.id, nameToken(name));
      const lineStart = lines.length + 1;
      if (component.kind !== "requirement.element") {
        const type = requirementDeclarationForData(
          component.semanticKind,
          data.requirementType,
        );
        lines.push(`    ${type} ${nameToken(name)} {`);
        if (str(data, "requirementId"))
          lines.push(`      id: ${quote(str(data, "requirementId"))}`);
        if (str(data, "text"))
          lines.push(`      text: ${quote(str(data, "text"))}`);
        const risk = str(data, "risk").toLowerCase(),
          verification = str(data, "verifyMethod").toLowerCase();
        if (risk && !(REQUIREMENT_RISKS as readonly string[]).includes(risk))
          throw new TypeError("MERMAID_REQUIREMENT_RISK_INVALID");
        if (
          verification &&
          !(REQUIREMENT_VERIFY_METHODS as readonly string[]).includes(
            verification,
          )
        )
          throw new TypeError("MERMAID_REQUIREMENT_VERIFY_METHOD_INVALID");
        if (risk) lines.push(`      risk: ${risk}`);
        if (verification) lines.push(`      verifymethod: ${verification}`);
        lines.push("    }");
      } else {
        lines.push(`    element ${nameToken(name)} {`);
        if (str(data, "elementType"))
          lines.push(`      type: ${quote(str(data, "elementType"))}`);
        if (str(data, "docRef"))
          lines.push(`      docref: ${quote(str(data, "docRef"))}`);
        lines.push("    }");
      }
      context.identity?.component(
        component.id,
        {
          kind: "requirement-node",
          name,
          element: component.kind === "requirement.element",
        },
        lineStart,
        lines.length,
      );
    }
    for (const connection of graph.connections) {
      const relation = str(
        connection.data as JsonObject,
        "label",
      ).toLowerCase();
      const from = idOf.get(connection.source.componentId),
        to = idOf.get(connection.target.componentId);
      if (
        !from ||
        !to ||
        !(REQUIREMENT_RELATION_TYPES as readonly string[]).includes(relation)
      )
        throw new TypeError("MERMAID_REQUIREMENT_RELATION_INVALID");
      lines.push(`    ${from} - ${relation} -> ${to}`);
      context.identity?.connection(
        connection.id,
        {
          kind: "requirement-edge",
          index: relationIndex++,
          sourceName: str(
            graph.components.find(
              (component) => component.id === connection.source.componentId,
            )!.data,
            "label",
          ),
          targetName: str(
            graph.components.find(
              (component) => component.id === connection.target.componentId,
            )!.data,
            "label",
          ),
          relation,
        },
        lines.length,
      );
    }
    return lines;
  },

  usecase(graph, _root, context) {
    if (usecaseSemanticIssues(graph).length)
      throw new TypeError("USECASE_SOURCE_SEMANTICS_INVALID");
    const declared = graph.components
      .map((component) => component.layout.direction)
      .find(
        (value) =>
          typeof value === "string" &&
          ["TB", "TD", "BT", "LR", "RL"].includes(value),
      );
    const lines = ["usecase-beta", `direction ${declared ?? "LR"}`];
    const accessibility = graph.metadata.accessibility;
    if (accessibility?.name) {
      if (/[\r\n]/.test(accessibility.name))
        throw new TypeError("USECASE_ACCESSIBLE_NAME_UNREPRESENTABLE");
      lines.push(`accTitle: ${accessibility.name}`);
    }
    if (accessibility?.description) {
      if (accessibility.description.includes("}"))
        throw new TypeError("USECASE_ACCESSIBLE_DESCRIPTION_UNREPRESENTABLE");
      lines.push("accDescr {", accessibility.description, "}");
    }
    const authorStyles = graph.metadata.usecaseStyles;
    const nodeBinding = (id: string) =>
      authorStyles?.nodes.find((entry) => entry.componentId === id);
    const edgeBinding = (id: string) =>
      authorStyles?.connections.find((entry) => entry.connectionId === id);
    const classSuffix = (id: string) => {
      const classes = nodeBinding(id)?.classes ?? [];
      return classes.length ? ":::" + classes.join(",") : "";
    };
    const used = new Set<string>();
    // Usecase IDENTIFIER and JSON_DECLARATION_START require word identifiers
    // in 12.2.0; the general helper permits invalid hyphens. All references
    // share this map. JSON's identifier also acts as its displayed title.
    // Reserve JSON titles first: actors/use cases have separate display labels
    // and can safely receive a collision suffix without renaming visible text.
    const identityOrder = [
      ...graph.components.filter(
        (component) => component.kind === "usecase.json",
      ),
      ...graph.components.filter(
        (component) => component.kind !== "usecase.json",
      ),
    ];
    const idOf = new Map(
      identityOrder.map((component) => {
        const raw =
          (component.kind === "usecase.json"
            ? str(component.data, "label") || component.id
            : component.id
          ).replace(/\W/g, "_") ||
          (component.kind === "usecase.json" ? "Payload" : "node");
        if (component.kind === "usecase.json" && used.has(raw))
          throw new Error(
            `USECASE_JSON_ID_COLLISION: ${component.id}: JSON titles resolve to the same official identifier "${raw}".`,
          );
        let id = raw,
          suffix = 2;
        while (used.has(id)) id = `${raw}_${suffix++}`;
        used.add(id);
        return [component.id, id];
      }),
    );
    const emit = (parentId: string | null, depth: number): void => {
      for (const component of graph.components.filter(
        (item) => (item.placement.parentId ?? null) === parentId,
      )) {
        const data = component.data as JsonObject;
        const id = idOf.get(component.id)!;
        const pad = indent(depth);
        const lineStart = lines.length + 1;
        if (component.kind === "usecase.note") continue;
        if (
          component.kind === "usecase.system-boundary" ||
          component.kind === "usecase.standalone-boundary"
        ) {
          lines.push(
            `${pad}systemBoundary ${id}(${quote(str(data, "title", component.id))})${str(data, "boundaryType") === "package" ? "@{ type: package }" : ""}${classSuffix(component.id)}`,
          );
          emit(component.id, depth + 1);
          lines.push(`${pad}end`);
        } else if (component.kind === "usecase.json") {
          const value =
            str(data, "jsonValue") ||
            JSON.stringify(
              Object.fromEntries(
                (
                  JSON.parse(str(data, "jsonRows", "[]")) as {
                    key: string;
                    value: string;
                  }[]
                ).map((row) => [row.key, row.value]),
              ),
            );
          lines.push(`${pad}json ${id}@${value}${classSuffix(component.id)}`);
        } else {
          const actorType = str(data, "actorType");
          const isActor = component.kind === "usecase.actor";
          if (isActor)
            validateUsecaseActorMetadata(data, (_path, code, message) => {
              throw new Error(`${code}: ${component.id}: ${message}`);
            });
          const metadata = isActor
            ? [
                ...(actorType && actorType !== "icon"
                  ? [`type: ${actorType}`]
                  : []),
                ...(str(data, "icon")
                  ? [`icon: ${quote(str(data, "icon"))}`]
                  : []),
                ...(typeof data.business === "boolean"
                  ? [`business: ${data.business}`]
                  : []),
              ]
            : typeof data.business === "boolean"
              ? [`business: ${data.business}`]
              : [];
          // Numeric entities are official syntax and survive sanitize/Markdown.
          // Escape the hash first in a single pass so literal #62; stays literal.
          const stereotype = str(data, "stereotype")
            ? ` <<${str(data, "stereotype").replace(/[#<>\s]/gu, (character) => `#${character.codePointAt(0)};`)}>>`
            : "";
          const label = actorLabel(
            str(data, "label", component.id),
            data.labelType === "markdown",
            data,
          );
          const rectangular = !isActor && data.useCaseShape === "rect";
          lines.push(
            `${pad}${isActor ? "actor " : ""}${id}${rectangular ? "[" : "("}${label}${rectangular ? "]" : ")"}${metadata.length ? `@{ ${metadata.join(", ")} }` : ""}${stereotype}${classSuffix(component.id)}`,
          );
        }
        context.identity?.component(
          component.id,
          {
            kind: "n-family-node",
            id,
            isGroup: component.kind === "usecase.system-boundary",
          },
          lineStart,
          lines.length,
        );
      }
    };
    emit(null, 0);
    // Official Usecase notes have anonymous, declaration-ordinal identities.
    // Their internal edges follow ALL ordinary relations in getData(), even
    // when canonical connections interleave note attachments and relations.
    const notes = graph.components.filter(
      (item) => item.kind === "usecase.note",
    );
    const noteIds = new Set(notes.map((note) => note.id));
    const noteLines = new Map<string, number>();
    for (const [ordinal, component] of notes.entries()) {
      const data = component.data as JsonObject,
        id = `note-${ordinal}`;
      idOf.set(component.id, id);
      lines.push(
        `note for ${idOf.get(str(data, "noteTarget")) ?? str(data, "noteTarget")} ${actorLabel(str(data, "label"), data.labelType === "markdown", data)}`,
      );
      noteLines.set(component.id, lines.length);
      context.identity?.component(
        component.id,
        { kind: "n-family-node", id, isGroup: false },
        lines.length,
      );
    }
    let index = 0;
    for (const connection of graph.connections) {
      if (
        noteIds.has(connection.source.componentId) ||
        noteIds.has(connection.target.componentId)
      )
        continue;
      const data = connection.data,
        relation = usecaseRelation(data),
        label = str(data, "label");
      const binding = edgeBinding(connection.id);
      let edgeId = relation.sourceId;
      if (
        !edgeId &&
        (relation.animate ||
          (binding &&
            (binding.classes.length || Object.keys(binding.inline).length)))
      )
        edgeId = `uc_edge_${index + 1}`;
      if (edgeId && used.has(edgeId))
        throw new TypeError("USECASE_EDGE_ALIAS_COLLISION");
      if (edgeId) used.add(edgeId);
      const prefix = edgeId ? edgeId + "@" : "",
        dashes = "-".repeat(relation.minlen + 1);
      const point =
        relation.end === "arrow_point"
          ? ">"
          : relation.end === "arrow_circle"
            ? "o"
            : relation.end === "arrow_cross"
              ? "x"
              : "";
      const back =
        relation.start === "arrow_point"
          ? "<"
          : relation.start === "arrow_circle"
            ? "o"
            : relation.start === "arrow_cross"
              ? "x"
              : "";
      const caption = actorLabel(label, data.labelType === "markdown", data);
      const operator =
        relation.type === "include" || relation.type === "extend"
          ? `${prefix}..> : ${relation.type}`
          : relation.type === "generalization"
            ? `${prefix}--|>`
            : label
              ? `${prefix}${back}-- ${caption} ${dashes}${point}`
              : `${prefix}${back}${dashes}${point}`;
      const relationLine = lines.length + 1;
      lines.push(
        `${idOf.get(connection.source.componentId)} ${operator} ${idOf.get(connection.target.componentId)}`,
      );
      if (edgeId && binding?.classes.length)
        lines.push(`class ${edgeId} ${binding.classes.join(",")}`);
      if (edgeId && binding && Object.keys(binding.inline).length)
        lines.push(
          `style ${edgeId} ${flowAuthorPaintDeclarations(binding.inline).join(",")}`,
        );
      if (edgeId && relation.animate)
        lines.push(
          `${edgeId}@{ ${relation.animation ? `animation: ${relation.animation}` : "animate: true"} }`,
        );
      context.identity?.connection(
        connection.id,
        {
          kind: "n-family-edge",
          index: index++,
          sourceId: idOf.get(connection.source.componentId)!,
          targetId: idOf.get(connection.target.componentId)!,
        },
        relationLine,
      );
    }
    for (const [ordinal, note] of notes.entries()) {
      const attachments = graph.connections.filter(
        (edge) =>
          edge.source.componentId === note.id ||
          edge.target.componentId === note.id,
      );
      const edge = attachments[0],
        targetId = str(note.data, "noteTarget");
      // Incomplete/ambiguous stored notes cannot receive a complete sidecar.
      // A note statement itself creates this edge; do not emit a second arrow.
      if (
        attachments.length !== 1 ||
        !edge ||
        edge.source.componentId !== note.id ||
        edge.target.componentId !== targetId ||
        edge.semanticFamily !== "usecase" ||
        edge.semanticKind !== "edge" ||
        edge.kind !== "connection.relation" ||
        edge.data.lineType !== "dotted" ||
        edge.data.startMarker !== "none" ||
        edge.data.endMarker !== "none"
      )
        continue;
      context.identity?.connection(
        edge.id,
        {
          kind: "n-family-edge",
          index: index + ordinal,
          sourceId: idOf.get(note.id)!,
          targetId: idOf.get(targetId)!,
        },
        noteLines.get(note.id)!,
      );
    }
    for (const definition of authorStyles?.classes ?? [])
      lines.push(
        `classDef ${definition.name} ${flowAuthorPaintDeclarations(definition.paint).join(",")}`,
      );
    for (const binding of authorStyles?.nodes ?? [])
      if (Object.keys(binding.inline).length)
        lines.push(
          `style ${idOf.get(binding.componentId)} ${flowAuthorPaintDeclarations(binding.inline).join(",")}`,
        );
    return lines;
  },

  sequence(_graph, root, context) {
    const objects = objectsOf(root);
    const lines = ["sequenceDiagram"];
    if (root) context.identity?.component(root.id, { kind: "diagram" }, 1);
    const nameOf = new Map<string, string>();
    const used = new Set<string>();
    validateSequenceActivationOwners(objects, (_pointer, code) => {
      throw Error(code);
    });
    validateSequenceAutonumber(objects, (_pointer, code) => {
      throw Error(code);
    });
    validateSequenceFragmentSections(objects, (_pointer, code) => {
      throw Error(code);
    });
    const activationOwners = new Map(
      objects
        .filter(
          (o) => o.type === "activation" && typeof o.messageId === "string",
        )
        .map((o) => [String(o.messageId), o]),
    );
    const activationLines = new Map<string, number>();
    validateSequenceLifecycle(objects, (_pointer, code) => {
      throw Error(code);
    });
    const participants = byOrder(
      objects.filter(
        (object) => object.type === "participant" || object.type === "actor",
      ),
    );
    const hasLifecycle = participants.some(
      (p) =>
        p.createMessageId !== undefined || p.destroyMessageId !== undefined,
    );
    const declarations = new Map<string, string>(),
      declarationLines = new Map<string, number>();
    const createdIndices = new Map<string, number>(),
      destroyedIndices = new Map<string, number>();
    for (const participant of participants) {
      const id = uniqueId(used, String(participant.id), "participant");
      const label = sequenceParticipantAlias(
        participant,
        str(participant, "label", id),
        _graph.metadata.mermaidConfig?.value,
      );
      nameOf.set(String(participant.id), id);
      const participantKind =
        participant.participantKind === undefined
          ? "participant"
          : participant.participantKind;
      if (
        participant.type === "participant" &&
        (typeof participantKind !== "string" ||
          ![
            "participant",
            "boundary",
            "control",
            "entity",
            "database",
            "collections",
            "queue",
          ].includes(participantKind))
      ) {
        throw Error("SEQUENCE_PARTICIPANT_KIND_UNSUPPORTED");
      }
      const config =
        participant.type === "participant" && participantKind !== "participant"
          ? `@{ "type": "${participantKind}" }`
          : "";
      declarations.set(
        String(participant.id),
        `${participant.type === "actor" ? "actor" : "participant"} ${id}${config}${label === id ? "" : ` as ${inline(label)}`}`,
      );
    }
    let nextParticipant = 0;
    const ordinaryPrefix = (): void => {
      while (
        nextParticipant < participants.length &&
        participants[nextParticipant]!.createMessageId === undefined
      ) {
        const participant = participants[nextParticipant++]!,
          id = String(participant.id);
        lines.push(`    ${declarations.get(id)}`);
        declarationLines.set(id, lines.length);
        if (!hasLifecycle && root)
          context.identity?.object(
            root.id,
            id,
            { kind: "sequence-actor", id: nameOf.get(id)! },
            lines.length,
          );
      }
    };
    ordinaryPrefix();
    const fragments = objects.filter(
      (object) => object.type === "loop" || object.type === "alt",
    );
    const parentOf = new Map<string, string>();
    for (const object of objects) {
      const parent =
        str(object, "fragmentId") ||
        (object.type === "message"
          ? [...fragments]
              .reverse()
              .find((fragment) =>
                strings(fragment, "messageIds").includes(String(object.id)),
              )?.id
          : undefined);
      if (typeof parent === "string") parentOf.set(String(object.id), parent);
    }
    for (const fragment of fragments) {
      const visited = new Set([String(fragment.id)]);
      let parent = parentOf.get(String(fragment.id));
      while (parent !== undefined) {
        if (visited.has(parent)) throw new Error("SEQUENCE_FRAGMENT_CYCLE");
        visited.add(parent);
        parent = parentOf.get(parent);
      }
    }
    // Canonical tokens and LINETYPE are verified together against Mermaid 12.2.0.
    const messageStyles: Readonly<
      Record<string, readonly [string, string, number, number]>
    > = {
      filled: ["->>", "-->>", 0, 1],
      open: ["->", "-->", 5, 6],
      cross: ["-x", "--x", 3, 4],
      point: ["-)", "--)", 24, 25],
      bidirectional: ["<<->>", "<<-->>", 33, 34],
      "filled-top": ["-|\\", "--|\\", 41, 51],
      "filled-bottom": ["-|/", "--|/", 42, 52],
      "stick-top": ["-\\\\", "--\\\\", 43, 53],
      "stick-bottom": ["-//", "--//", 44, 54],
      "filled-top-reverse": ["/|-", "/|--", 45, 55],
      "filled-bottom-reverse": ["\\|-", "\\|--", 46, 56],
      "stick-top-reverse": ["//-", "//--", 47, 57],
      "stick-bottom-reverse": ["\\\\-", "\\\\--", 48, 58],
    };
    const styleOf = (
      lineStyle: string,
      arrow: string,
    ): { token: string; type: number } => {
      if (
        !["solid", "dashed", "dotted"].includes(lineStyle) ||
        !Object.hasOwn(messageStyles, arrow)
      ) {
        throw Error("SEQUENCE_MESSAGE_STYLE_UNSUPPORTED");
      }
      const dashed = lineStyle !== "solid";
      const [solidToken, dashedToken, solidType, dashedType] =
        messageStyles[arrow]!;
      return {
        token: dashed ? dashedToken : solidToken,
        type: dashed ? dashedType : solidType,
      };
    };
    let eventIndex = 0;
    const emptyBranch = (
      depth: number,
      layoutEvents: { index: number; type: 2 }[],
    ) => {
      const available = participants
        .slice(0, nextParticipant)
        .filter((p) => !destroyedIndices.has(String(p.id)));
      const names = [available[0], available.at(-1)]
        .filter((p, i, all) => p && all.indexOf(p) === i)
        .map((p) => nameOf.get(String(p!.id)));
      if (!names.length)
        throw Error("SEQUENCE_EMPTY_FRAGMENT_PARTICIPANT_REQUIRED");
      // Mermaid 12.2 leaves empty fragment bounds undefined. An empty note
      // initializes those bounds without inventing a business message.
      lines.push(
        `${indent(depth)}%% Empty branch layout compatibility (Mermaid 12.2)`,
      );
      lines.push(`${indent(depth)}Note over ${names.join(",")}: `);
      context.sequenceLayoutEvents?.push(eventIndex);
      layoutEvents.push({ index: eventIndex++, type: 2 });
    };
    const emit = (
      parentId?: string,
      depth = 2,
      layoutEvents?: { index: number; type: 2 }[],
    ): void => {
      let drawable = false;
      const fillEmptyBranch = () => {
        if (!layoutEvents || drawable) return;
        emptyBranch(depth, layoutEvents);
        drawable = true;
      };
      for (const object of objects.filter(
        (object) => parentOf.get(String(object.id)) === parentId,
      )) {
        const pad = indent(depth);
        if (object.type === "message") {
          drawable = true;
          const created = participants.find(
            (p) => p.createMessageId === object.id,
          );
          if (created) {
            if (participants[nextParticipant] !== created)
              throw Error("SEQUENCE_LIFECYCLE_ORDER_INVALID");
            const id = String(created.id);
            lines.push(`${pad}create ${declarations.get(id)}`);
            declarationLines.set(id, lines.length);
            createdIndices.set(id, eventIndex);
            nextParticipant++;
            ordinaryPrefix();
          }
          const destroyed = participants.find(
            (p) => p.destroyMessageId === object.id,
          );
          if (destroyed) {
            lines.push(`${pad}destroy ${nameOf.get(String(destroyed.id))}`);
            destroyedIndices.set(String(destroyed.id), eventIndex);
          }
          if (
            (object.arrow !== undefined && typeof object.arrow !== "string") ||
            (object.lineStyle !== undefined &&
              (typeof object.lineStyle !== "string" ||
                !["solid", "dashed", "dotted"].includes(object.lineStyle)))
          ) {
            throw Error("SEQUENCE_MESSAGE_STYLE_UNSUPPORTED");
          }
          const from =
            nameOf.get(str(object, "fromId")) ?? str(object, "fromId");
          const to = nameOf.get(str(object, "toId")) ?? str(object, "toId");
          const { token, type } = styleOf(
            str(object, "lineStyle", "solid"),
            str(object, "arrow", "filled"),
          );
          const central =
            object.centralConnection === undefined
              ? "none"
              : object.centralConnection;
          if (
            typeof central !== "string" ||
            !["none", "source", "target", "both"].includes(central)
          )
            throw Error("SEQUENCE_CENTRAL_CONNECTION_INVALID");
          const sourceCentral = central === "source" || central === "both",
            targetCentral = central === "target" || central === "both";
          lines.push(
            `${pad}${from}${sourceCentral ? "()" : ""}${token}${targetCentral ? "()" : activationOwners.has(String(object.id)) ? "+" : ""}${to}: ${inline(sequenceMessageText(object, str(object, "text"), _graph.metadata.mermaidConfig?.value))}`,
          );
          if (activationOwners.has(String(object.id)))
            activationLines.set(String(object.id), lines.length);
          const events = [{ index: eventIndex++, type }];
          // One author statement owns its official implicit activation helpers.
          if (targetCentral) events.push({ index: eventIndex++, type: 59 });
          if (sourceCentral) events.push({ index: eventIndex++, type: 60 });
          if (root)
            context.identity?.object(
              root.id,
              String(object.id),
              { kind: "sequence-event", events },
              lines.length,
            );
        } else if (object.type === "fragment-section") {
          fillEmptyBranch();
          drawable = false;
          const parent = objects.find((o) => o.id === object.fragmentId);
          const section = sequenceFragmentSectionKind(parent);
          if (!section) throw Error("SEQUENCE_SECTION_INVALID");
          lines.push(
            `${indent(Math.max(2, depth - 1))}${section.token}${str(object, "label") ? ` ${inline(str(object, "label"))}` : ""}`,
          );
          if (root)
            context.identity?.object(
              root.id,
              String(object.id),
              {
                kind: "sequence-event",
                events: [{ index: eventIndex, type: section.type }],
              },
              lines.length,
            );
          eventIndex++;
        } else if (object.type === "autonumber") {
          const suffix =
            object.visible === false
              ? " off"
              : object.start === undefined
                ? ""
                : ` ${sequenceNumberToken(object.start)}${object.step === undefined ? "" : ` ${sequenceNumberToken(object.step)}`}`;
          lines.push(`${pad}autonumber${suffix}`);
          if (root)
            context.identity?.object(
              root.id,
              String(object.id),
              {
                kind: "sequence-event",
                events: [{ index: eventIndex, type: 26 }],
              },
              lines.length,
            );
          eventIndex++;
        } else if (object.type === "activation") {
          if (object.messageId === undefined)
            lines.push(
              `${pad}${bool(object, "active") ? "activate" : "deactivate"} ${nameOf.get(str(object, "participantId")) ?? str(object, "participantId")}`,
            );
          if (root)
            context.identity?.object(
              root.id,
              String(object.id),
              {
                kind: "sequence-event",
                events: [
                  { index: eventIndex, type: bool(object, "active") ? 17 : 18 },
                ],
              },
              typeof object.messageId === "string"
                ? activationLines.get(object.messageId)!
                : lines.length,
            );
          eventIndex++;
        } else if (object.type === "note") {
          drawable = true;
          const placement = str(object, "placement", "over");
          const owners = sequenceNoteSpan(
            participants.map((p) => String(p.id)),
            strings(object, "participantIds"),
            placement,
          ).map((id) => nameOf.get(id) ?? id);
          lines.push(
            `${pad}Note ${placement === "over" ? `over ${owners.join(",")}` : `${placement} of ${owners[0]}`}: ${inline(str(object, "text"))}`,
          );
          if (root)
            context.identity?.object(
              root.id,
              String(object.id),
              {
                kind: "sequence-event",
                events: [{ index: eventIndex, type: 2 }],
              },
              lines.length,
            );
          eventIndex++;
        } else if (object.type === "loop" || object.type === "alt") {
          const kind = str(object, "fragmentKind", String(object.type));
          const fragmentTypes: Readonly<
            Record<string, readonly [number, number]>
          > = {
            loop: [10, 11],
            alt: [12, 14],
            opt: [15, 16],
            par: [19, 21],
            par_over: [32, 21],
            rect: [22, 23],
            critical: [27, 29],
            break: [30, 31],
          };
          const types = fragmentTypes[kind] ?? [-1, -1];
          const lineStart = lines.length + 1;
          const events = [{ index: eventIndex++, type: types[0] }];
          const childLayoutEvents: { index: number; type: 2 }[] = [];
          lines.push(`${pad}${kind} ${inline(str(object, "label"))}`);
          emit(String(object.id), depth + 1, childLayoutEvents);
          if (
            (kind === "alt" || kind === "critical") &&
            !objects.some(
              (o) =>
                o.type === "fragment-section" && o.fragmentId === object.id,
            )
          ) {
            for (const branch of strings(object, "branches").slice(1)) {
              lines.push(
                `${pad}${kind === "alt" ? "else" : "option"} ${inline(branch)}`,
              );
              events.push({
                index: eventIndex++,
                type: kind === "alt" ? 13 : 28,
              });
              // Legacy label-only branches have no owned statements.
              emptyBranch(depth + 1, childLayoutEvents);
            }
          }
          lines.push(`${pad}end`);
          events.push({ index: eventIndex++, type: types[1] });
          if (root)
            context.identity?.object(
              root.id,
              String(object.id),
              {
                kind: "sequence-event",
                events,
                ...(childLayoutEvents.length
                  ? { layoutEvents: childLayoutEvents }
                  : {}),
              },
              lineStart,
              lines.length,
            );
          drawable = true;
        }
      }
      fillEmptyBranch();
    };
    emit();
    for (const participant of hasLifecycle ? participants : []) {
      const id = String(participant.id),
        creationIndex = createdIndices.get(id),
        destructionIndex = destroyedIndices.get(id);
      if (root)
        context.identity?.object(
          root.id,
          id,
          {
            kind: "sequence-actor",
            id: nameOf.get(id)!,
            ...(creationIndex === undefined ? {} : { creationIndex }),
            ...(destructionIndex === undefined ? {} : { destructionIndex }),
          },
          declarationLines.get(id)!,
        );
    }
    return lines;
  },

  zenuml(graph, root, context) {
    const objects = objectsOf(root);
    const lines = ["zenuml"];
    let participantOrdinal = 0,
      messageOrdinal = 0,
      selfOrdinal = 0,
      callOrdinal = 0,
      returnOrdinal = 0,
      conditionalOrdinal = 0;
    if (graph.metadata.title !== undefined) {
      const title = graph.metadata.title;
      if (
        !title.trim() ||
        /[\u0000-\u001f<>`]|\$\$|&\w+;|:[\w+-]+:/.test(title)
      )
        throw Error("ZENUML_TITLE_RETAINED_UNSUPPORTED");
      lines.push(`    title ${title}`);
    }
    context.identity?.component(root!.id, { kind: "diagram" }, 1);
    const zenIdentity = (
      object: JsonObject,
      kind: string,
      ordinal: number,
      line = lines.length,
    ) =>
      context.identity?.object(
        root!.id,
        String(object.id),
        { kind: "zenuml-source", type: kind, ordinal },
        line,
      );
    const nameOf = new Map<string, string>();
    const usedNames = new Set<string>();
    for (const participant of objects.filter(
      (object) => object.type === "participant" || object.type === "alias",
    )) {
      const label = str(participant, "label", String(participant.id));
      const name =
        participant.type === "alias" ? str(participant, "alias") : label;
      if (!/^[\p{L}_][\p{L}\p{N}_-]*$/u.test(name) || usedNames.has(name))
        throw new Error("ZENUML_PARTICIPANT_IDENTIFIER_UNSUPPORTED");
      if (/["\r\n\\]/.test(label))
        throw new Error("ZENUML_ALIAS_LABEL_UNSUPPORTED");
      usedNames.add(name);
      nameOf.set(String(participant.id), name);
      lines.push(
        `    ${name}${participant.type === "alias" ? ` as "${label}"` : ""}`,
      );
      zenIdentity(participant, "participant", participantOrdinal++);
    }
    const emitted = new Set<unknown>(
      objects
        .filter((o) => o.type === "participant" || o.type === "alias")
        .map((o) => o.id),
    );
    const singleStatement = (value: string): string => {
      if (/[\r\n]/.test(value) || zenUmlStatements(value).length !== 1)
        throw new Error("ZENUML_STATEMENT_UNSUPPORTED");
      return value;
    };
    const actor = (value: string) => {
      const name = nameOf.get(value);
      if (!name) throw new Error("ZENUML_ENDPOINT_NOT_FOUND");
      return name;
    };
    const emit = (
      parentId?: string,
      branch?: "then" | "else",
      depth = 1,
      call?: Record<string, unknown>,
    ): void => {
      if (depth > 128) throw new Error("ZENUML_SCOPE_DEPTH_UNSUPPORTED");
      for (const object of objects) {
        if (
          object.type === "participant" ||
          object.type === "alias" ||
          object.type === "nested-block"
        )
          continue;
        if ((object.parentId ?? undefined) !== parentId) continue;
        if (branch !== undefined && (object.branch ?? "then") !== branch)
          continue;
        if (emitted.has(object.id)) throw new Error("ZENUML_SCOPE_CYCLE");
        emitted.add(object.id);
        const pad = "    ".repeat(depth);
        if (object.type === "message") {
          lines.push(
            pad +
              singleStatement(
                `${actor(str(object, "fromId"))}->${actor(str(object, "toId"))}: ${str(object, "text")}`,
              ),
          );
          zenIdentity(
            object,
            object.fromId === object.toId ? "self-message" : "message",
            object.fromId === object.toId ? selfOrdinal++ : messageOrdinal++,
          );
        } else if (object.type === "sync-call") {
          const to = actor(str(object, "toId")),
            fromId = str(object, "fromId");
          const callText = `${fromId ? actor(fromId) + "->" : ""}${to}.${str(object, "label")}`;
          if (!parseZenUmlCall(callText) || parseZenUmlCall(callText)!.block)
            throw new Error("ZENUML_CALL_LABEL_UNSUPPORTED");
          singleStatement(callText);
          if (!fromId && call) throw new Error("ZENUML_NESTED_CALLER_MISSING");
          const blocks = objects.filter(
            (b) => b.type === "nested-block" && b.parentId === object.id,
          );
          if (blocks.length > 1) throw new Error("ZENUML_CALL_BLOCK_DUPLICATE");
          const block = blocks[0];
          lines.push(`${pad}${callText}${block ? " {" : ""}`);
          zenIdentity(
            object,
            object.fromId === object.toId ? "self-call" : "call",
            object.fromId === object.toId ? selfOrdinal++ : messageOrdinal++,
          );
          const occurrenceOrdinal = callOrdinal++;
          if (block) {
            zenIdentity(block, "call-body", occurrenceOrdinal);
            emitted.add(block.id);
            emit(String(block.id), undefined, depth + 1, object);
            lines.push(`${pad}}`);
          }
        } else if (object.type === "conditional") {
          const condition = singleStatement(
            `if(${str(object, "expression")}) {`,
          );
          lines.push(pad + condition);
          zenIdentity(object, "conditional", conditionalOrdinal++);
          emit(String(object.id), "then", depth + 1, call);
          if (
            object.hasElse === true ||
            objects.some((o) => o.parentId === object.id && o.branch === "else")
          ) {
            lines.push(`${pad}} else {`);
            emit(String(object.id), "else", depth + 1, call);
          }
          lines.push(`${pad}}`);
        } else if (object.type === "return") {
          if (object.replyStyle === "arrow") {
            lines.push(
              pad +
                singleStatement(
                  `${actor(str(object, "fromId"))}-->${actor(str(object, "toId"))}: ${str(object, "text")}`,
                ),
            );
          } else {
            if (
              (object.callId !== undefined && object.callId !== call?.id) ||
              (object.fromId !== undefined && object.fromId !== call?.toId) ||
              (object.toId !== undefined && object.toId !== call?.fromId)
            )
              throw new Error("ZENUML_RETURN_CALL_MISMATCH");
            lines.push(pad + singleStatement(`return ${str(object, "text")}`));
          }
          zenIdentity(object, "return", returnOrdinal++);
        } else throw new Error("ZENUML_OBJECT_UNSUPPORTED");
      }
    };
    emit();
    if (emitted.size !== objects.length)
      throw new Error("ZENUML_SCOPE_UNREACHABLE");
    return lines;
  },

  journey(graph, root, context) {
    return emitJourneySource(graph, root, context.identity);
  },

  gantt(graph, root, context) {
    const objects = objectsOf(root);
    context.gantt?.begin(root!.id);
    const lines = ["gantt"];
    // Older imports retained the horizontal padding from the Gantt title token.
    const title = graph.metadata.title?.replace(/^[ \t]+|[ \t]+$/g, "");
    if (title) {
      lines.push(`    title ${ganttSourceText(title, "title")}`);
      context.gantt?.title(title, lines.length);
    }
    const dateFormatObject = ofType(objects, "date-format")[0];
    const dateFormat = str(dateFormatObject, "pattern", "YYYY-MM-DD");
    if (
      /[\r\n;#]/.test(dateFormat) ||
      dateFormat.trim() !== dateFormat ||
      !dateFormat
    )
      throw new TypeError(
        "GANTT_SOURCE_SEMANTICS_INVALID: Invalid dateFormat.",
      );
    lines.push(`    dateFormat ${dateFormat}`);
    context.gantt?.dateFormat(
      dateFormatObject ? String(dateFormatObject.id) : undefined,
      dateFormat,
      lines.length,
    );
    const ganttSettings = [
      ["axisFormat", dateFormatObject?.axisFormat],
      ["tickInterval", dateFormatObject?.tickInterval],
      ["todayMarker", dateFormatObject?.todayMarker],
      ["weekday", dateFormatObject?.weekday],
      ["weekend", dateFormatObject?.weekend],
    ] as const;
    for (const [keyword, value] of ganttSettings)
      if (typeof value === "string")
        lines.push(
          `    ${keyword} ${ganttSourceText(value, keyword === "todayMarker" ? "title" : "exclude")}`,
        );
    if (dateFormatObject?.topAxis === true) lines.push("    topAxis");
    if (dateFormatObject?.inclusiveEndDates === true)
      lines.push("    inclusiveEndDates");
    if (
      Array.isArray(dateFormatObject?.includes) &&
      dateFormatObject.includes.length
    )
      lines.push(
        `    includes ${dateFormatObject.includes.map((value) => ganttSourceText(value, "exclude")).join(", ")}`,
      );
    const exclusions = byOrder(ofType(objects, "exclude"));
    if (exclusions.length) {
      lines.push(
        `    excludes ${exclusions.map((row) => ganttSourceText(row.rule, "exclude")).join(", ")}`,
      );
      for (const row of exclusions)
        context.gantt?.exclude(String(row.id), String(row.rule), lines.length);
    }
    const tasks = [...ofType(objects, "task"), ...ofType(objects, "milestone")];
    const dependencies = ganttTaskDependencies(objects);
    const idOf = new Map<string, string>();
    tasks.forEach((task, index) => idOf.set(String(task.id), `t${index + 1}`));
    const criticalIds = new Set(
      ofType(objects, "critical-task").map((marker) => str(marker, "taskId")),
    );
    const statusTag = (task: JsonObject): string => {
      const status = str(task, "status");
      const flags = status === "done" || status === "active" ? [status] : [];
      if (status === "critical" || criticalIds.has(String(task.id)))
        flags.push("crit");
      return flags.length === 0 ? "" : flags.join(", ") + ", ";
    };
    const emitTask = (task: JsonObject): void => {
      const objectId = String(task.id),
        label = ganttSourceText(task.label, "task"),
        id = idOf.get(objectId)!;
      const predecessors = dependencies.get(objectId)!;
      const start = predecessors.length
        ? `after ${predecessors.map((value) => idOf.get(value)!).join(" ")}`
        : ganttSourceDate(
            task.type === "milestone" ? task.date : task.startTime,
            dateFormat,
          );
      const until = Array.isArray(task.untilTaskIds)
        ? task.untilTaskIds.map((value) => {
            const target = idOf.get(String(value));
            if (!target)
              throw new TypeError(
                "GANTT_SOURCE_SEMANTICS_INVALID: Missing until reference.",
              );
            return target;
          })
        : [];
      const duration = until.length
        ? `until ${until.join(" ")}`
        : task.fixedEnd === true
          ? ganttSourceFixedEnd(
              task.endTime,
              dateFormat,
              dateFormatObject?.inclusiveEndDates === true,
            )
          : task.type === "milestone" && task.duration === undefined
            ? "0d"
            : ganttSourceDuration(task.duration);
      if (task.type === "milestone") {
        lines.push(
          `    ${label}: milestone, ${statusTag(task)}${id}, ${start}, ${duration}`,
        );
      } else {
        lines.push(
          `    ${label}: ${task.vert === true ? "vert, " : ""}${statusTag(task)}${id}, ${start}, ${duration}`,
        );
      }
      context.gantt?.task({
        objectId,
        kind: task.type === "milestone" ? "milestone" : "task",
        nativeId: id,
        label,
        line: lines.length,
        start,
        duration,
        predecessorIds: predecessors,
        status: str(task, "status", "planned"),
        critical:
          str(task, "status") === "critical" || criticalIds.has(objectId),
      });
      for (const row of byOrder(
        ofType(objects, "dependency").filter((row) => row.taskId === objectId),
      ))
        context.gantt?.dependency(
          String(row.id),
          objectId,
          String(row.dependsOnTaskId),
          lines.length,
        );
      for (const row of byOrder(
        ofType(objects, "critical-task").filter(
          (row) => row.taskId === objectId,
        ),
      ))
        context.gantt?.critical(String(row.id), objectId, lines.length);
    };
    const sections = byOrder(ofType(objects, "section")),
      byId = new Map(sections.map((section) => [String(section.id), section]));
    if (tasks.some((task) => !byId.has(str(task, "sectionId"))))
      throw new TypeError(
        "GANTT_SOURCE_SEMANTICS_INVALID: Missing section owner.",
      );
    // The statement-free default queue must precede every named section.
    for (const section of [
      ...sections.filter((section) => section.title === ""),
      ...sections.filter((section) => section.title !== ""),
    ]) {
      const title = ganttSourceText(section.title, "section");
      if (title) lines.push(`    section ${title}`);
      context.gantt?.section(
        String(section.id),
        title,
        title ? lines.length : null,
      );
      for (const task of byOrder(
        tasks.filter((task) => str(task, "sectionId") === String(section.id)),
      ))
        emitTask(task);
    }
    return lines;
  },

  timeline(_graph, root, context) {
    const rawObjects = root?.data?.objects;
    if (
      !Array.isArray(rawObjects) ||
      rawObjects.some(
        (row) => row === null || typeof row !== "object" || Array.isArray(row),
      )
    )
      throw new Error(
        "TIMELINE_OBJECTS_INVALID: objects must be an array of semantic records.",
      );
    const timeline = resolveTimeline(rawObjects as readonly JsonObject[]);
    const direction = root?.layout?.direction ?? "LR";
    if (direction !== "LR" && direction !== "TD")
      throw new Error(
        "TIMELINE_DIRECTION_INVALID: direction must be LR or TD.",
      );
    context.timeline?.begin(root!.id, direction);
    const lines = [`timeline ${direction}`];
    if (timeline.title) {
      lines.push(
        `    title ${timelineSourceText(timeline.title.text, "title", timeline.title.id)}`,
      );
      context.timeline?.title(
        timeline.title.id,
        String(timeline.title.text),
        lines.length,
      );
    }
    const emitPeriods = (periods: typeof timeline.ungroupedPeriods): void => {
      for (const period of periods) {
        // Inline separator padding is part of the official period token.
        // Separate lines preserve both period and event raw whitespace.
        lines.push(
          `    ${timelineSourceText(period.label, "period", period.id)}`,
        );
        context.timeline?.task(period.id, String(period.label), lines.length);
        // Keyword whitespace can cross LF (accTitle/accDescr cross multiple
        // LFs). A blank line plus an official # comment stops lookahead without
        // becoming semantic data. %% comments would be stripped too early.
        if (
          /^(?:title|section|accTitle|accDescr)\s*$/i.test(String(period.label))
        )
          lines.push("", "    # Timeline raw token boundary");
        for (const event of timeline.eventsByPeriod.get(period.id) ?? []) {
          lines.push(
            `      : ${timelineSourceText(event.label, "event", event.id)}`,
          );
          context.timeline?.event(event.id, String(event.label), lines.length);
        }
      }
    };
    emitPeriods(timeline.ungroupedPeriods);
    const groupsByOwner = new Map(
      timeline.groups.map((group) => [group.owner.id, group]),
    );
    for (const section of timeline.sections) {
      lines.push(
        `    section ${timelineSourceText(section.title, "section", section.id)}`,
      );
      context.timeline?.section(
        section.id,
        String(section.title),
        lines.length,
      );
      const group = groupsByOwner.get(section.id);
      if (group) emitPeriods(group.periods);
    }
    return lines;
  },

  mindmap(_graph, root, context) {
    const objects = objectsOf(root);
    const lines = ["mindmap"];
    if (root) context.identity?.component(root.id, { kind: "diagram" }, 1);
    const roots = byOrder(ofType(objects, "root"));
    const nodes = objects.filter((object) =>
      ["root", "branch", "leaf"].includes(String(object.type)),
    );
    const childrenOf = (parentId: string): readonly JsonObject[] =>
      byOrder(nodes.filter((node) => str(node, "parentId") === parentId));
    const shapeText = (node: JsonObject): string => {
      const label = inline(str(node, "label", "节点"));
      const shape = resolveMindmapShape(str(node, "shape", "default"));
      if (shape === "circle") return `((${label}))`;
      if (shape === "rounded-rect") return `(${label})`;
      if (shape === "rect") return `[${label}]`;
      if (shape === "cloud") return `)${label}(`;
      if (shape === "bang") return `))${label}((`;
      if (shape === "hexagon") return `{{${label}}}`;
      return label;
    };
    let nodeIndex = 0;
    const walk = (
      node: JsonObject,
      depth: number,
      parentIndex: number | null,
    ): void => {
      const index = nodeIndex++;
      lines.push(`${indent(depth)}${shapeText(node)}`);
      const lineStart = lines.length;
      if (str(node, "icon"))
        lines.push(`${indent(depth)}::icon(${inline(str(node, "icon"))})`);
      if (node.cssClass !== undefined) {
        if (
          typeof node.cssClass !== "string" ||
          /[\u0000-\u001f]/.test(node.cssClass)
        )
          throw new TypeError("MINDMAP_CLASS_INVALID");
        if (node.cssClass.trim())
          lines.push(`${indent(depth)}:::${node.cssClass}`);
      }
      if (root)
        context.identity?.object(
          root.id,
          String(node.id),
          { kind: "mindmap-node", index, parentIndex },
          lineStart,
          lines.length,
        );
      for (const child of childrenOf(String(node.id)))
        walk(child, depth + 1, index);
    };
    for (const node of roots) walk(node, 1, null);
    return lines;
  },

  kanban(graph, root, context) {
    const objects = assertOrdinaryKanbanGraph(graph),
      lines = ["kanban"];
    let columnOrdinal = 0,
      cardOrdinal = 0;
    for (const column of orderedKanbanObjects(
      objects.filter((v) => v.type === "column"),
    )) {
      const alias = `column${++columnOrdinal}`;
      lines.push(`  ${alias}[${kanbanSourceText(column.title)}]`);
      context.kanban?.add({
        objectId: column.id,
        type: "column",
        alias,
        line: lines.length,
        ordinal: columnOrdinal - 1,
        text: String(column.title),
      });
      for (const card of orderedKanbanObjects(
        objects.filter((v) => v.type === "card" && v.columnId === column.id),
      )) {
        const alias = `card${++cardOrdinal}`,
          metadata = objects.filter((v) => v.cardId === card.id),
          attributes: string[] = [];
        for (const [type, key, field] of [
          ["metadata-assignee", "assigned", "value"],
          ["metadata-ticket", "ticket", "ticket"],
          ["metadata-priority", "priority", "level"],
        ] as const) {
          const object = metadata.find((v) => v.type === type);
          if (object)
            attributes.push(`${key}: "${kanbanSourceText(object[field])}"`);
        }
        lines.push(
          `    ${alias}[${kanbanSourceText(card.title)}]${attributes.length ? `@{ ${attributes.join(", ")} }` : ""}`,
        );
        context.kanban?.add({
          objectId: card.id,
          type: "card",
          alias,
          line: lines.length,
          ordinal: cardOrdinal - 1,
          ownerId: column.id,
          text: String(card.title),
        });
        for (const object of metadata)
          context.kanban?.add({
            objectId: object.id,
            type: object.type as
              "metadata-assignee" | "metadata-priority" | "metadata-ticket",
            alias,
            line: lines.length,
            ordinal: object.order,
            ownerId: card.id,
            text: String(
              object.type === "metadata-assignee"
                ? object.value
                : object.type === "metadata-ticket"
                  ? object.ticket
                  : object.level,
            ),
          });
      }
    }
    return lines;
  },

  architecture(graph, root, context) {
    const lines: string[] = [];
    for (const statement of architectureEmissionStatements(graph, {
      syntax: context.syntax,
    })) {
      lines.push(statement.text);
      if (!root || !statement.locator) continue;
      if (statement.objectId)
        context.identity?.object(
          root.id,
          statement.objectId,
          statement.locator,
          lines.length,
        );
      else
        context.identity?.component(root.id, statement.locator, lines.length);
    }
    return lines;
  },

  block(graph, root, context) {
    assertBlockOrdinaryContract(graph);
    const objects = objectsOf(root),
      lines = ["block-beta"];
    if (root) context.identity?.component(root.id, { kind: "diagram" }, 1);
    const columns = ofType(objects, "columns")[0];
    if (columns) {
      lines.push(`  columns ${columns.count === -1 ? "auto" : columns.count}`);
      if (root)
        context.identity?.object(
          root.id,
          String(columns.id),
          { kind: "block-columns" },
          lines.length,
        );
    }
    const idOf = new Map<string, string>();
    let nextId = 0;
    for (const object of objects)
      if (["block", "composite-group"].includes(String(object.type)))
        idOf.set(String(object.id), `b${++nextId}`);
    const visit = (
      parentId: string | undefined,
      indent: string,
      path: string,
    ): void => {
      let slot = 0;
      for (const block of objects) {
        if (
          block.parentId !== parentId ||
          !["block", "composite-group", "spacer"].includes(String(block.type))
        )
          continue;
        const at = `${path}/${slot}`;
        if (block.type === "spacer") {
          const count = num(block, "columns", 1);
          lines.push(`${indent}space:${count}`);
          if (root)
            context.identity?.object(
              root.id,
              String(block.id),
              { kind: "block-spacer", path: at, count },
              lines.length,
            );
          slot += count;
          continue;
        }
        const id = idOf.get(String(block.id))!,
          start = lines.length + 1,
          text = quote(str(block, "label", ""));
        if (block.type === "composite-group") {
          lines.push(`${indent}block:${id}[${text}]`);
          const hasChildren = objects.some(
            (child) =>
              child.parentId === block.id &&
              ["block", "composite-group", "spacer"].includes(
                String(child.type),
              ),
          );
          if (block.columns !== undefined)
            lines.push(
              `${indent}  columns ${block.columns === -1 ? "auto" : block.columns}`,
            );
          else if (!hasChildren) lines.push(`${indent}  columns auto`);
          visit(String(block.id), indent + "  ", at + "/children");
          lines.push(`${indent}end`);
        } else {
          const span =
              typeof block.columns === "number" ? `:${block.columns}` : "",
            shape = block.shape,
            directions = block.directions;
          const issue = blockShapeMetadataIssue(shape, directions);
          if (issue) throw Error("INVALID_BLOCK_SHAPE: " + issue);
          const delimiters: Readonly<
            Record<
              Exclude<BlockShape, "block_arrow">,
              readonly [string, string]
            >
          > = {
            square: ["[", "]"],
            round: ["(", ")"],
            stadium: ["([", "])"],
            subroutine: ["[[", "]]"],
            cylinder: ["[(", ")]"],
            circle: ["((", "))"],
            rect_left_inv_arrow: [">", "]"],
            diamond: ["{", "}"],
            hexagon: ["{{", "}}"],
            lean_right: ["[/", "/]"],
            lean_left: ["[\\", "\\]"],
            trapezoid: ["[/", "\\]"],
            inv_trapezoid: ["[\\", "/]"],
            doublecircle: ["(((", ")))"],
          };

          if (shape === "block_arrow")
            lines.push(
              `${indent}${id}<[${text}]>(${(directions as string[]).join(",")})${span}`,
            );
          else {
            const [open, close] =
              delimiters[
                (shape ?? "square") as Exclude<BlockShape, "block_arrow">
              ];
            lines.push(`${indent}${id}${open}${text}${close}${span}`);
          }
        }
        if (root)
          context.identity?.object(
            root.id,
            String(block.id),
            {
              kind: "block-node",
              id,
              path: at,
              group: block.type === "composite-group",
            },
            start,
            lines.length,
          );
        slot++;
      }
    };
    visit(undefined, "  ", "/getBlocks");
    for (const block of objects)
      if (Array.isArray(block.styles) && block.styles.length) {
        const id = idOf.get(String(block.id));
        if (!id) throw Error("BLOCK_STYLE_OWNER_INVALID");
        lines.push(
          `  style ${id} ${(block.styles as readonly string[]).join(",")}`,
        );
      }
    let index = 0;
    for (const edge of objects) {
      if (edge.type !== "edge") continue;
      const source = idOf.get(str(edge, "sourceId"))!,
        target = idOf.get(str(edge, "targetId"))!;
      lines.push(
        edge.label
          ? `  ${source} -- ${quote(String(edge.label))} --> ${target}`
          : `  ${source} --> ${target}`,
      );
      if (root)
        context.identity?.object(
          root.id,
          String(edge.id),
          {
            kind: "block-edge",
            index: index++,
            sourceId: source,
            targetId: target,
          },
          lines.length,
        );
    }
    return lines;
  },

  packet(graph, root, context) {
    const objects = assertOrdinaryPacketGraph(graph),
      lines = ["packet-beta"],
      title = objects.find((object) => object.type === "title");
    if (title) {
      lines.push(`title ${packetSourceText(title.text)}`);
      context.packet?.add({
        objectId: title.id,
        type: "title",
        line: lines.length,
        ordinal: 0,
        text: String(title.text),
      });
    }
    let ordinal = 0;
    for (const field of objects) {
      if (field.type !== "bit-field") continue;
      lines.push(
        `${field.start}-${field.end}: "${packetSourceText(field.name)}"`,
      );
      context.packet?.add({
        objectId: field.id,
        type: "bit-field",
        line: lines.length,
        ordinal: ordinal++,
        text: String(field.name),
        start: field.start as number,
        end: field.end as number,
      });
    }
    for (const [index, layout] of objects
      .filter((object) => object.type === "multi-field-layout")
      .entries())
      context.packet?.add({
        objectId: layout.id,
        type: "multi-field-layout",
        line: 1,
        ordinal: index,
        fieldIds: layout.fieldIds as readonly string[],
      });
    return lines;
  },

  pie(_graph, root, context) {
    const objects = objectsOf(root);
    const title = ofType(objects, "title")[0];
    const header = ofType(objects, "show-data").some((object) =>
      bool(object, "enabled"),
    )
      ? "pie showData"
      : "pie";
    const lines = [
      title ? `${header} title ${inline(str(title, "text"))}` : header,
    ];
    if (root) {
      context.identity?.component(root.id, { kind: "diagram" }, 1);
      if (title)
        context.identity?.object(
          root.id,
          String(title.id),
          { kind: "setting", name: "title" },
          1,
        );
      for (const setting of ofType(objects, "show-data"))
        context.identity?.object(
          root.id,
          String(setting.id),
          { kind: "setting", name: "showData" },
          1,
        );
    }
    for (const [index, slice] of ofType(objects, "slice").entries()) {
      lines.push(
        `    ${quote(str(slice, "label", "分片"))} : ${num(slice, "value")}`,
      );
      if (root)
        context.identity?.object(
          root.id,
          String(slice.id),
          { kind: "pie-slice", index },
          lines.length,
        );
    }
    return lines;
  },

  quadrant(graph, _root, context) {
    const objects = assertOrdinaryQuadrantGraph(graph),
      lines = ["quadrantChart"];
    const label = (
      raw: string,
      placeholder: string,
      format = quote,
    ): string => {
      if (context.syntax !== "universal" || !NON_ASCII_LABEL.test(raw))
        return format(raw);
      lines.push(`    %% ${raw.replace(/\s+/g, " ").trim()}`);
      return placeholder;
    };
    const title = objects.find((object) => object.type === "title");
    if (title) {
      lines.push(`    title ${label(String(title.text), "Title", inline)}`);
      context.quadrant?.add({
        objectId: title.id,
        type: "title",
        line: lines.length,
        ordinal: 0,
        captions: [String(title.text)],
      });
    }
    for (const axis of objects.filter((object) => object.type === "axis")) {
      const captions = quadrantAxisCaptions(String(axis.name)),
        orientation = axis.orientation as "x" | "y";
      const ends = captions.map((text, index) =>
        label(text, `${orientation}-${index}`),
      );
      lines.push(`    ${orientation}-axis ${ends.join(" --> ")}`);
      context.quadrant?.add({
        objectId: axis.id,
        type: "axis",
        line: lines.length,
        ordinal: orientation === "x" ? 0 : 1,
        orientation,
        captions,
      });
    }
    const positions = ["top-right", "top-left", "bottom-left", "bottom-right"];
    for (const quadrant of objects.filter(
      (object) => object.type === "quadrant",
    )) {
      const slot = positions.indexOf(String(quadrant.position));
      lines.push(
        `    quadrant-${slot + 1} ${label(String(quadrant.name), `Q${slot + 1}`)}`,
      );
      context.quadrant?.add({
        objectId: quadrant.id,
        type: "quadrant",
        line: lines.length,
        ordinal: slot,
        slot,
        captions: [String(quadrant.name)],
      });
    }
    let ordinal = 0;
    for (const point of objects.filter((object) => object.type === "point")) {
      lines.push(
        `    ${label(String(point.label), `p${ordinal + 1}`)}: [${quadrantCoordinate(Number(point.x))}, ${quadrantCoordinate(Number(point.y))}]`,
      );
      context.quadrant?.add({
        objectId: point.id,
        type: "point",
        line: lines.length,
        ordinal: ordinal++,
        x: Number(point.x),
        y: Number(point.y),
        captions: [String(point.label)],
      });
    }
    return lines;
  },

  radar(graph, _root, context) {
    const objects = assertOrdinaryRadarGraph(graph),
      lines = ["radar-beta"],
      title = objects.find((row) => row.type === "title"),
      axes = objects.filter((row) => row.type === "axis"),
      curves = objects.filter((row) => row.type === "curve");
    if (title) {
      lines.push(`    title ${radarText(title.text, true)}`);
      context.radar?.add({
        objectId: title.id,
        type: "title",
        line: lines.length,
        ordinal: 0,
        name: String(title.text),
      });
    }
    lines.push(
      `    axis ${axes.map((row, index) => `axis_${index + 1}[${JSON.stringify(radarText(row.name))}]`).join(", ")}`,
    );
    axes.forEach((row, index) =>
      context.radar?.add({
        objectId: row.id,
        type: "axis",
        line: lines.length,
        ordinal: index,
        name: String(row.name),
        sourceName: `axis_${index + 1}`,
        max: Number(row.max),
      }),
    );
    // Source ordinal, never label matching, binds duplicate display names.
    curves.forEach((row, index) => {
      const values = row.values as readonly number[];
      lines.push(
        `    curve curve_${index + 1}[${JSON.stringify(radarText(row.name))}]{${values.map(radarNumber).join(", ")}}`,
      );
      context.radar?.add({
        objectId: row.id,
        type: "curve",
        line: lines.length,
        ordinal: index,
        name: String(row.name),
        sourceName: `curve_${index + 1}`,
        values,
      });
    });
    const graticule = objects.find((row) => row.type === "graticule");
    if (graticule) {
      lines.push(`    graticule ${graticule.value}`);
      context.radar?.add({
        objectId: graticule.id,
        type: "graticule",
        line: lines.length,
        ordinal: 0,
        graticule: graticule.value as "circle" | "polygon",
      });
    }
    lines.push(`    max ${radarNumber(Number(axes[0]!.max))}`);
    for (const [ordinal, row] of objects
      .filter((row) => row.type === "max")
      .entries())
      context.radar?.add({
        objectId: row.id,
        type: "max",
        line: lines.length,
        ordinal,
        axisId: String(row.axisId),
        max: Number(row.value),
      });
    for (const [ordinal, row] of objects
      .filter((row) => row.type === "multiple-curves")
      .entries())
      context.radar?.add({
        objectId: row.id,
        type: "multiple-curves",
        line: lines.length,
        ordinal,
        curveIds: row.curveIds as readonly string[],
      });
    return lines;
  },

  sankey(graph, root, context) {
    const content = resolveSankeyContent(graph);
    context.sankey?.begin(root!.id);
    const lines = ["sankey-beta"];
    const nameOf = new Map<string, string>();
    for (const node of content.nodes) {
      // The pinned official lexer accepts ASCII CSV fields; quoted fields can
      // carry CR/LF but its prepareText pass changes repeated line breaks.
      // Refuse a non-representable authored label instead of silently changing
      // it, renaming a node, or escaping an alternate dialect.
      if (
        !node.label ||
        node.label.trim() !== node.label ||
        /[^\x20-\x7e]/.test(node.label)
      ) {
        throw new TypeError("SANKEY_SOURCE_LABEL_UNREPRESENTABLE");
      }
      nameOf.set(node.objectId, node.label);
      context.sankey?.node(node);
    }
    const csv = (value: string): string =>
      /[",]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
    for (const value of content.values) {
      const source = nameOf.get(value.sourceId)!,
        target = nameOf.get(value.targetId)!;
      lines.push(`${csv(source)},${csv(target)},${value.value}`);
      context.sankey?.value(value, source, target, lines.length);
    }
    return lines;
  },

  swimlanes(graph, root, context) {
    const objects = assertSwimlanesOrdinaryContract(graph),
      lanes = objects.filter((o) => o.type === "lane"),
      nodes = objects.filter(
        (o) => o.type === "node" || o.type === "standalone-node",
      );
    const lines = [
        `swimlane-beta ${lanes[0]?.orientation === "vertical" ? "TB" : "LR"}`,
      ],
      ids = new Map(nodes.map((o, i) => [String(o.id), `n${i + 1}`]));
    context.identity?.component(root!.id, { kind: "diagram" }, 1);
    const node = (object: JsonObject, indent: string) => {
      const id = ids.get(String(object.id))!,
        shape = String(object.shape ?? "rect"),
        label = quote(String(object.label)),
        forms: Record<string, readonly [string, string]> = {
          rect: ["[", "]"],
          diamond: ["{", "}"],
          parallelogram: ["[/", "/]"],
          rounded: ["(", ")"],
          stadium: ["([", "])"],
          circle: ["((", "))"],
          hexagon: ["{{", "}}"],
        };
      const form = forms[shape];
      if (!form) throw Error("SWIMLANES_SHAPE_RETAINED_UNSUPPORTED");
      lines.push(indent + id + form[0] + label + form[1]);
      context.identity?.object(
        root!.id,
        String(object.id),
        { kind: "swimlanes-node", id, group: false },
        lines.length,
      );
    };
    lanes.forEach((lane, index) => {
      const id = `lane${index + 1}`;
      lines.push(`  subgraph ${id}[${quote(String(lane.title))}]`);
      context.identity?.object(
        root!.id,
        String(lane.id),
        { kind: "swimlanes-node", id, group: true },
        lines.length,
      );
      const members = (lane.nodeIds as string[]).length
        ? (lane.nodeIds as string[]).map((id) =>
            nodes.find((n) => n.id === id)!,
          )
        : nodes.filter((n) => n.type === "node" && n.laneId === lane.id);
      members.forEach((o) => node(o, "    "));
      lines.push("  end");
    });
    nodes
      .filter((o) => o.type === "standalone-node")
      .forEach((o) => node(o, "  "));
    let index = 0;
    for (const edge of objects.filter((o) => o.type === "edge")) {
      const sourceId = ids.get(String(edge.sourceId))!,
        targetId = ids.get(String(edge.targetId))!,
        label =
          edge.label === undefined || edge.label === ""
            ? ""
            : `|${quote(String(edge.label))}|`;
      lines.push(`  ${sourceId} -->${label} ${targetId}`);
      context.identity?.object(
        root!.id,
        String(edge.id),
        { kind: "swimlanes-edge", index: index++, sourceId, targetId },
        lines.length,
      );
    }
    return lines;
  },

  treemap(graph, _root, context) {
    const { objects, ordered } = assertOrdinaryTreemapGraph(graph),
      lines = ["treemap-beta"],
      title = objects.find((row) => row.type === "title");
    if (title) {
      lines.push(`title ${treemapText(title.text)}`);
      context.treemap?.add({
        objectId: title.id,
        type: "title",
        line: lines.length,
        ordinal: -1,
        canonicalIndex: objects.indexOf(title),
        parentOrdinal: null,
        depth: 0,
        label: String(title.text),
      });
    }
    // Walk every current branch/leaf. Source identity follows this traversal;
    // current canonical IDs, hierarchy references and array order stay intact.
    for (const [ordinal, row] of ordered.entries()) {
      const object = row.object,
        label = treemapText(object.label);
      lines.push(
        `${"  ".repeat(row.depth)}${JSON.stringify(label)}${object.type === "leaf-value" ? `: ${treemapNumber(Number(object.value))}` : ""}`,
      );
      context.treemap?.add({
        objectId: object.id,
        type: object.type,
        line: lines.length,
        ordinal,
        canonicalIndex: row.canonicalIndex,
        parentOrdinal: row.parentOrdinal,
        depth: row.depth,
        label,
        ...(object.type === "leaf-value"
          ? { value: Number(object.value) }
          : {}),
      });
    }
    return lines;
  },

  treeview(_graph, root, context) {
    const objects = objectsOf(root);
    const lines = ["treeView-beta"];
    if (root) context.identity?.component(root.id, { kind: "diagram" }, 1);
    const nodes = [...ofType(objects, "directory"), ...ofType(objects, "file")];
    const ids = new Set(nodes.map((node) => String(node.id)));
    const childrenOf = (parentId: string): readonly JsonObject[] =>
      byOrder(nodes.filter((node) => str(node, "parentId") === parentId));
    let nodeIndex = 0;
    const walk = (
      node: JsonObject,
      depth: number,
      parentIndex: number | null,
    ): void => {
      const index = nodeIndex++;
      const suffix = node.type === "directory" ? "/" : "";
      const cssClass = str(node, "cssClass")
        ? ` :::${inline(str(node, "cssClass"))}`
        : "";
      const icon = str(node, "icon")
        ? ` icon(${str(node, "icon") === "none" ? "" : inline(str(node, "icon"))})`
        : "";
      const description = str(node, "description")
        ? ` ## ${inline(str(node, "description"))}`
        : "";
      lines.push(
        `${indent(depth)}${inline(str(node, "label", "节点"))}${suffix}${cssClass}${icon}${description}`,
      );
      if (root)
        context.identity?.object(
          root.id,
          String(node.id),
          { kind: "treeview-node", index, parentIndex },
          lines.length,
        );
      for (const child of childrenOf(String(node.id)))
        walk(child, depth + 1, index);
    };
    for (const node of byOrder(
      nodes.filter((node) => !ids.has(str(node, "parentId"))),
    ))
      walk(node, 1, null);
    return lines;
  },

  venn(graph, _root, context) {
    const objects = assertOrdinaryVennGraph(graph),
      lines = ["venn-beta"],
      names = new Map(
        objects
          .filter((row) => row.type === "set")
          .map((row) => [row.id, vennSetSourceId(row)]),
      );
    const title = objects.find((row) => row.type === "title");
    if (title) {
      lines.push(`  title ${String(title.text)}`);
      context.venn?.add({
        objectId: title.id,
        type: "title",
        line: lines.length,
        ordinal: 0,
        captions: [String(title.text)],
        sets: [],
      });
    }
    for (const [index, row] of objects
      .filter((row) => row.type === "set")
      .entries()) {
      const label = String(row.label),
        name = vennSetSourceId(row);
      lines.push(
        `set "${name}"${row.labelExplicit || label !== name ? `["${label}"]` : ""}${row.size !== undefined ? `: ${row.size}` : ""}`,
      );
      context.venn?.add({
        objectId: row.id,
        type: "set",
        line: lines.length,
        ordinal: index,
        captions: [label],
        sets: [name],
      });
    }
    for (const [index, row] of objects
      .filter((row) =>
        ["union", "pairwise-union", "higher-arity-union"].includes(row.type),
      )
      .entries()) {
      const sets = (row.setIds as readonly string[]).map((id) =>
          names.get(id)!,
        ),
        label = String(row.label);
      lines.push(
        `union ${sets.map((name) => `"${name}"`).join(",")}${label ? `["${label}"]` : ""}${row.size !== undefined ? `: ${row.size}` : ""}`,
      );
      context.venn?.add({
        objectId: row.id,
        type: row.type as "union" | "pairwise-union" | "higher-arity-union",
        line: lines.length,
        ordinal: index,
        captions: [label],
        sets,
      });
    }
    for (const [index, row] of objects
      .filter((row) => row.type === "text")
      .entries()) {
      const sets = row.sets as string[];
      lines.push(
        `text ${sets.map((name) => `"${name}"`).join(",")} "${row.sourceId}"${row.label !== undefined ? `["${row.label}"]` : ""}`,
      );
      context.venn?.add({
        objectId: row.id,
        type: "text",
        line: lines.length,
        ordinal: index,
        captions: [String(row.label ?? row.sourceId)],
        sets,
      });
    }
    for (const [index, row] of objects
      .filter((row) => row.type === "style")
      .entries()) {
      const sets = row.targets as string[],
        keys = row.keys as string[],
        values = row.values as string[];
      lines.push(
        `style ${sets.map((name) => `"${name}"`).join(",")} ${keys.map((key, i) => `${key}:"${values[i]}"`).join(",")}`,
      );
      context.venn?.add({
        objectId: row.id,
        type: "style",
        line: lines.length,
        ordinal: index,
        captions: [],
        sets,
      });
    }
    return lines;
  },

  wardley(graph, _root, context) {
    return [...emitStructuralFamilySource(graph, context.identity)];
  },

  xychart(graph, _root, context) {
    const objects = assertOrdinaryXYChartGraph(graph),
      lines = ["xychart-beta"];
    const title = objects.find((v) => v.type === "title"),
      x = objects.find((v) => v.type === "x-axis")!,
      y =
        objects.find((v) => v.type === "y-axis") ??
        objects.find((v) => v.type === "axis")!;
    if (title) {
      lines.push(`    title ${quote(String(title.text))}`);
      context.xychart?.add({
        objectId: title.id,
        type: "title",
        line: lines.length,
        ordinal: 0,
        text: String(title.text),
      });
    }
    const categories = x.categories as readonly string[];
    lines.push(
      `    x-axis${x.title ? ` ${quote(String(x.title))}` : ""} [${categories.map(quote).join(", ")}]`,
    );
    context.xychart?.add({
      objectId: x.id,
      type: "x-axis",
      line: lines.length,
      ordinal: 0,
      text: String(x.title ?? ""),
      categories,
    });
    const caption = String(y.type === "axis" ? y.name : y.title);
    lines.push(
      `    y-axis${caption ? ` ${quote(caption)}` : ""} ${xyChartNumber(Number(y.minimum))} --> ${xyChartNumber(Number(y.maximum))}`,
    );
    for (const axis of objects.filter(
      (v) => v.type === "axis" || v.type === "y-axis",
    ))
      context.xychart?.add({
        objectId: axis.id,
        type: axis.type as "axis" | "y-axis",
        line: lines.length,
        ordinal: 0,
        text: caption,
        minimum: Number(y.minimum),
        maximum: Number(y.maximum),
      });
    let ordinal = 0;
    // Canonical object order is source series order. Never group bars/lines.
    for (const row of objects.filter((v) =>
      ["bar", "line", "named-line"].includes(v.type),
    )) {
      const values = row.values as readonly number[],
        text = row.type === "named-line" ? String(row.name) : "";
      lines.push(
        `    ${row.type === "bar" ? "bar" : "line"}${text ? ` ${quote(text)}` : ""} [${values.map(xyChartNumber).join(", ")}]`,
      );
      context.xychart?.add({
        objectId: row.id,
        type: row.type as "bar" | "line" | "named-line",
        line: lines.length,
        ordinal: ordinal++,
        text,
        values,
        categories,
      });
    }
    return lines;
  },

  cynefin(graph, _root, context) {
    return [...emitStructuralFamilySource(graph, context.identity)];
  },

  ishikawa(graph, _root, context) {
    return [...emitStructuralFamilySource(graph, context.identity)];
  },

  eventmodeling(graph, root, context) {
    const objects = objectsOf(root);
    // Source emission has a wider supported vocabulary than native capture
    // (inline payloads and qualified namespaces are legal here), but unknown
    // business fields must never disappear merely because no writer reads them.
    const sourceFields: Readonly<Record<string, readonly string[]>> = {
      slice: ["label", "order"],
      "time-frame": [
        "label",
        "kind",
        "frameKind",
        "entityLabel",
        "sliceId",
        "sourceFrameIds",
        "inlineData",
        "dataEntityId",
        "order",
      ],
      ui: ["timeFrameId", "label", "namespace", "order"],
      command: ["timeFrameId", "label", "namespace", "order"],
      event: ["timeFrameId", "label", "namespace", "order"],
      "read-model": ["timeFrameId", "label", "namespace", "order"],
      "inline-data": ["timeFrameId", "payload", "order"],
      "data-entity": ["name", "payload", "dataType", "order"],
    };
    for (const object of objects) {
      const fields = Object.hasOwn(sourceFields, String(object.type))
        ? sourceFields[String(object.type)]
        : undefined;
      if (
        !fields ||
        Object.keys(object).some(
          (key) => !["id", "type", ...fields].includes(key),
        )
      ) {
        throw Error(
          object.type === "data-entity"
            ? "EVENTMODELING_DATA_ENTITY_INVALID"
            : "EVENTMODELING_OBJECT_UNCLASSIFIED",
        );
      }
    }
    const frames = byOrder(ofType(objects, "time-frame"));
    const frameById = new Map(frames.map((frame) => [String(frame.id), frame]));
    const definitions = byOrder(ofType(objects, "data-entity")),
      definitionById = new Map(
        definitions.map((value) => [String(value.id), value]),
      );
    // Source emission supports legacy inline payloads and qualified namespaces.
    // Named-data declarations also need token and reference validation;
    // stricter native capture/restore eligibility stays at its existing callers.
    const dataNames = new Set<string>(),
      dataOrders = new Set<number>();
    const dataFields = new Set([
      "id",
      "type",
      "name",
      "payload",
      "dataType",
      "order",
    ]);
    for (const definition of definitions) {
      const { id, name, payload, order, dataType } = definition;
      if (
        typeof id !== "string" ||
        !id ||
        objects.filter((object) => object.id === id).length !== 1 ||
        Object.keys(definition).some((key) => !dataFields.has(key)) ||
        typeof name !== "string" ||
        !/^[A-Za-z_]\w*$/.test(name) ||
        dataNames.has(name) ||
        !isEventmodelingDataBlock(payload) ||
        typeof order !== "number" ||
        !Number.isSafeInteger(order) ||
        order < 0 ||
        dataOrders.has(order) ||
        (dataType !== undefined &&
          (typeof dataType !== "string" ||
            ![
              "figma",
              "html",
              "jsobj",
              "json",
              "md",
              "salt",
              "text",
              "uri",
            ].includes(dataType)))
      )
        throw Error("EVENTMODELING_DATA_ENTITY_INVALID");
      dataNames.add(name);
      dataOrders.add(order);
    }
    for (const frame of frames) {
      if (frame.dataEntityId === undefined) continue;
      if (
        typeof frame.dataEntityId !== "string" ||
        !definitionById.has(frame.dataEntityId)
      )
        throw Error("EVENTMODELING_DATA_ENTITY_NOT_FOUND");
      if (frame.inlineData !== undefined)
        throw Error("EVENTMODELING_DATA_REFERENCE_CONFLICT");
    }
    const kindCode: Record<string, string> = {
      ui: "ui",
      command: "cmd",
      event: "evt",
      "read-model": "rmo",
      processor: "pcr",
    };
    const sourceKinds: Record<string, readonly string[]> = {
      ui: ["read-model"],
      command: ["ui", "processor"],
      event: ["command"],
      "read-model": ["event"],
      processor: ["read-model"],
    };
    const labels = new Set<string>();
    for (const frame of frames) {
      const label = str(frame, "label"),
        entity = str(frame, "entityLabel"),
        kind = str(frame, "kind");
      if (!/^\d{1,3}$/.test(label) || labels.has(label))
        throw new Error("EVENTMODELING_FRAME_LABEL_UNSUPPORTED");
      if (!/^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*$/.test(entity) || !kindCode[kind])
        throw new Error("EVENTMODELING_ENTITY_UNSUPPORTED");
      labels.add(label);
    }
    // Child objects are projections of a frame, never additional official frames.
    // Do not choose between conflicting editable mirrors or silently discard duplicates.
    for (const object of objects.filter(
      (object) =>
        object.type !== "time-frame" &&
        object.type !== "data-entity" &&
        object.type !== "slice",
    )) {
      const frame = frameById.get(str(object, "timeFrameId"));
      if (!frame) throw new Error("EVENTMODELING_FRAME_NOT_FOUND");
      if (object.type === "inline-data") {
        if (
          !["command", "event"].includes(str(frame, "kind")) ||
          object.payload !== frame.inlineData
        )
          throw new Error("EVENTMODELING_INLINE_DATA_CONFLICT");
      } else {
        const entity = [str(object, "namespace"), str(object, "label")]
          .filter(Boolean)
          .join(".");
        if (
          !["ui", "command", "event", "read-model"].includes(
            String(object.type),
          ) ||
          object.type !== frame.kind ||
          entity !== frame.entityLabel
        )
          throw new Error("EVENTMODELING_ENTITY_CONFLICT");
      }
    }
    const lines = ["eventmodeling"];
    if (root) context.identity?.component(root.id, { kind: "diagram" }, 1);
    for (const frame of frames) {
      const children = objects.filter(
        (object) => object.timeFrameId === frame.id,
      );
      if (
        children.filter((object) => object.type !== "inline-data").length > 1 ||
        children.filter((object) => object.type === "inline-data").length > 1
      )
        throw new Error("EVENTMODELING_PROJECTION_DUPLICATE");
      const kind = str(frame, "kind");
      const sources = strings(frame, "sourceFrameIds")
        .map((id) => {
          const source = frameById.get(id);
          if (!source || !sourceKinds[kind]!.includes(str(source, "kind")))
            throw new Error("EVENTMODELING_SOURCE_INVALID");
          return ` ->> ${str(source, "label")}`;
        })
        .join("");
      const data = str(frame, "inlineData");
      if (data && !/^(?:\{[^\r\n]*\}|'[^\r\n]*'|"[^\r\n]*")$/.test(data))
        throw new Error("EVENTMODELING_INLINE_DATA_UNSUPPORTED");
      const namedData =
        frame.dataEntityId === undefined
          ? undefined
          : definitionById.get(String(frame.dataEntityId));
      if (frame.dataEntityId !== undefined && !namedData)
        throw Error("EVENTMODELING_DATA_ENTITY_NOT_FOUND");
      lines.push(
        `${frame.frameKind === "reset" ? "rf" : "tf"} ${str(frame, "label")} ${kindCode[kind]} ${str(frame, "entityLabel")}${sources}${namedData ? ` [[${str(namedData, "name")}]]` : ""}${data ? ` ${data}` : ""}`,
      );
      if (root) {
        context.identity?.object(
          root.id,
          String(frame.id),
          {
            kind: "eventmodeling-frame",
            name: String(frame.label),
            projection: "frame",
          },
          lines.length,
        );
        for (const child of children)
          context.identity?.object(
            root.id,
            String(child.id),
            {
              kind: "eventmodeling-frame",
              name: String(frame.label),
              projection:
                child.type === "inline-data" ? "inline-data" : "entity",
            },
            lines.length,
          );
      }
    }
    // Payload is the entire official token. Keep its authored body byte-for-byte;
    // do not infer definitions from rendered labels or expand shared references.
    for (const [index, definition] of definitions.entries()) {
      const lineStart =
        lines.reduce((count, line) => count + line.split("\n").length, 0) + 1;
      lines.push(
        `data ${str(definition, "name")}${definition.dataType === undefined ? "" : " `" + str(definition, "dataType") + "`"} ${str(definition, "payload")}`,
      );
      const lineEnd = lines.reduce(
        (count, line) => count + line.split("\n").length,
        0,
      );
      if (root)
        context.identity?.object(
          root.id,
          String(definition.id),
          {
            kind: "eventmodeling-data-entity",
            index,
            name: String(definition.name),
          },
          lineStart,
          lineEnd,
        );
    }
    return lines;
  },

  agentflow(_graph, root) {
    const objects = objectsOf(root);
    validateAgentflowStyles(objects, (_pointer, code, message) => {
      throw new Error(`${code}: ${message}`);
    });
    const containers = ofType(objects, "flow-container");
    const nodes = objects.filter((object) =>
      ["task-node", "action-node", "typed-shapes"].includes(
        String(object.type),
      ),
    );
    const connectors = ofType(objects, "connector");
    const idOf = new Map<string, string>();
    nodes.forEach((node, index) => idOf.set(String(node.id), `n${index + 1}`));
    const containerIdOf = new Map<string, string>();
    containers.forEach((container, index) =>
      containerIdOf.set(String(container.id), `f${index + 1}`),
    );
    containers.forEach((container) =>
      idOf.set(String(container.id), containerIdOf.get(String(container.id))!),
    );
    connectors.forEach((connector, index) =>
      idOf.set(String(connector.id), `k${index + 1}`),
    );
    // TD 与 TB 同义，官方两个都收；这里原样保留用户声明。
    const declared = String(root?.layout.direction ?? "TB");
    const direction = ["TB", "TD", "BT", "LR", "RL"].includes(declared)
      ? declared
      : "TB";
    const lines = [`agentflow-beta ${direction}`];
    const array = (row: JsonObject, key: string): string[] =>
      Array.isArray(row[key]) ? (row[key] as string[]) : [];
    const emitClasses = (
      id: string,
      classes: readonly string[],
      pad: string,
    ) => {
      for (const name of classes) lines.push(`${pad}class ${id} ${name}`);
    };
    const emitStyles = (id: string, row: JsonObject, pad: string) => {
      const styles = array(row, "styles");
      if (styles.length) lines.push(`${pad}style ${id} ${styles.join(",")}`);
    };
    // Ordered aggregated author declarations. Only classDef decodes escaped
    // commas; inline/linkStyle arrays must retain the grammar's raw split.
    for (const definition of ofType(objects, "class-definition")) {
      for (const group of agentflowClassDeclarationGroups(
        array(definition, "styles"),
      )!) {
        lines.push(
          `  classDef ${str(definition, "className")} ${group.map((value) => value.replaceAll(",", "\\,")).join(",")}`,
        );
      }
    }
    const labelToken = (row: JsonObject, fallback = ""): string => {
      const label = agentflowLabelSource(str(row, "label", fallback));
      // Keep literal line breaks. The parser trims a quoted space to the
      // official empty string, whereas an empty quoted token is rejected.
      const markdown = str(row, "labelType") === "markdown";
      const body = label === "" ? " " : label;
      const quoted = quoteClassTitle(body, true);
      return markdown ? `"\`${quoted.slice(1, -1)}\`"` : quoted;
    };

    const declareConnector = (
      connector: Record<string, unknown>,
      pad: string,
    ): void => {
      const id = idOf.get(String(connector.id))!;
      lines.push(
        `${pad}connector ${id}[${labelToken(connector, "connector")}]`,
      );
      const body: string[] = [];
      for (const key of ["protocol", "endpoint", "description"]) {
        const value = str(connector, key);
        if (value !== "") body.push(`${key}: ${quote(value)}`);
      }
      if (body.length) lines.push(`${pad}${id}@{ ${body.join(", ")} }`);
      emitClasses(id, array(connector, "classes"), pad);
      emitStyles(id, connector, pad);
    };

    // 节点自己声明的元数据键（官方约定词表）。
    const metadataSuffix = (node: Record<string, unknown>): string => {
      // action-node 没有 shape 字段：它对应的就是官方 action 形状。
      const parts: string[] = [
        `shape: ${str(node, "shape", String(node.type) === "action-node" ? "action" : "task")}`,
      ];
      const label = str(node, "label", "节点");
      if (label !== "") {
        // Official ordinary-node metadata accepts JSON/YAML escaped text and
        // an effective type; this retains literal quotes, backticks and lines.
        parts.push(`label: ${JSON.stringify(agentflowLabelSource(label))}`);
        parts.push(
          `labelType: ${str(node, "labelType") === "markdown" ? "markdown" : "text"}`,
        );
      }
      for (const key of [
        "description",
        "instruction",
        "model",
        "params",
        "returns",
        "value",
        "example",
        "connectorRef",
      ]) {
        const value = str(node, key);
        if (value !== "") parts.push(`${key}: ${quote(value)}`);
      }
      return `@{ ${parts.join(", ")} }`;
    };
    const declareNode = (node: Record<string, unknown>, pad: string): void => {
      const id = idOf.get(String(node.id)) ?? "n0";
      lines.push(
        `${pad}${id}[${str(node, "label") === "" ? labelToken(node) : "Node"}]${metadataSuffix(node)}`,
      );
      emitClasses(id, array(node, "classes"), pad);
      emitStyles(id, node, pad);
    };

    const containerKey = (container: Record<string, unknown>): string =>
      str(container, "containerId");
    const childrenOf = (parentId: string): Record<string, unknown>[] =>
      containers.filter((container) =>
        parentId === ""
          ? containerKey(container) === ""
          : containerKey(container) === parentId,
      );
    const nodesOf = (parentId: string): Record<string, unknown>[] =>
      nodes.filter((node) =>
        parentId === ""
          ? str(node, "containerId") === ""
          : str(node, "containerId") === parentId,
      );

    const connectorsOf = (parentId: string): Record<string, unknown>[] =>
      connectors.filter(
        (connector) => str(connector, "containerId") === parentId,
      );

    const emitContainer = (
      container: Record<string, unknown>,
      pad: string,
    ): void => {
      const id = containerIdOf.get(String(container.id))!;
      // Header metadata changes the subgraph without inventing a same-ID
      // vertex. A post-end `id@{...}` would erase subgraph-only class styles.
      const extra: string[] = [];
      if (str(container, "view") === "collapsed")
        extra.push('view: "collapsed"');
      for (const key of ["algorithm", "instruction", "model"]) {
        const value = str(container, key);
        if (value !== "") extra.push(`${key}: ${quote(value)}`);
      }
      const classes = array(container, "classes");
      const shadow = Array.isArray(container.vertexClasses);
      const order = shadow
        ? agentflowFlowClassOrder(classes, array(container, "vertexClasses"))!
        : undefined;
      if (order?.vertexFirst) {
        lines.push(`${pad}${id}`);
        emitClasses(id, order.prefix, pad);
      }
      lines.push(
        `${pad}flow ${id}[${labelToken(container, "流程")}]${extra.length ? `@{ ${extra.join(", ")} }` : ""}`,
      );
      if (str(container, "direction") !== "")
        lines.push(`${pad}  direction ${str(container, "direction")}`);
      for (const node of nodesOf(String(container.id)))
        declareNode(node, `${pad}  `);
      for (const connector of connectorsOf(String(container.id)))
        declareConnector(connector, `${pad}  `);
      for (const child of childrenOf(String(container.id)))
        emitContainer(child, `${pad}  `);
      lines.push(`${pad}end`);
      if (order) {
        if (!order.vertexFirst) {
          emitClasses(id, order.prefix, pad);
          lines.push(`${pad}${id}`);
        }
        emitClasses(id, order.common, pad);
      } else emitClasses(id, classes, pad);
      emitStyles(id, container, pad);
    };

    for (const connector of connectorsOf("")) declareConnector(connector, "  ");
    for (const node of nodesOf("")) declareNode(node, "  ");
    for (const container of childrenOf("")) emitContainer(container, "  ");

    const operatorOf = (type: string): string =>
      type === "reference-edge"
        ? "-.-"
        : type === "failure-edge"
          ? "--x"
          : "-->";
    let edgeIndex = 0;
    for (const edge of objects) {
      const type = String(edge.type);
      if (
        !["edge", "reference-edge", "failure-edge", "nested-edge"].includes(
          type,
        )
      )
        continue;
      const from = idOf.get(str(edge, "sourceId"));
      const to = idOf.get(str(edge, "targetId"));
      if (!from || !to) continue;
      const label =
        typeof edge.label === "string" ? `|${labelToken(edge)}|` : "";
      const classes = array(edge, "classes");
      const id = `e${edgeIndex + 1}`;
      lines.push(
        `  ${from} ${classes.length ? `${id}@` : ""}${operatorOf(type)}${label} ${to}`,
      );
      emitClasses(id, classes, "  ");
      const authored = array(edge, "styles").filter(
        (style) =>
          !(
            type === "edge" &&
            edge.lineStyle === "solid" &&
            /^stroke-dasharray:\s*5\s+3$/i.test(style)
          ),
      );
      // Agentflow -.- means a reference (no arrow). Keep sequence semantics.
      const styles =
        type === "edge" &&
        edge.lineStyle === "dashed" &&
        !authored.some((item) => /^stroke-dasharray\s*:/i.test(item))
          ? [...authored, "stroke-dasharray:5 3"]
          : authored;
      if (styles.length)
        lines.push(`  linkStyle ${edgeIndex} ${styles.join(",")}`);
      if (str(edge, "curve"))
        lines.push(
          `  linkStyle ${edgeIndex} interpolate ${str(edge, "curve")}`,
        );
      edgeIndex++;
    }
    const defaults = ofType(objects, "edge-defaults")[0];
    if (defaults) {
      const styles = array(defaults, "styles");
      if (styles.length) lines.push(`  linkStyle default ${styles.join(",")}`);
      if (str(defaults, "curve"))
        lines.push(`  linkStyle default interpolate ${str(defaults, "curve")}`);
    }
    return lines;
  },

  gitgraph(graph, root, context) {
    return emitGitgraphSource(graph, root, context.identity);
  },

  railroad(graph, _root, context) {
    const { objects } = assertOrdinaryRailroadGraph(graph),
      lines = ["railroad-ebnf-beta"];
    if (graph.metadata.title)
      lines.push(`title ${JSON.stringify(graph.metadata.title)}`);
    for (const [index, rule] of objects
      .filter((row) => row.type === "grammar-rule")
      .entries()) {
      lines.push(`${String(rule.name)} = ${String(rule.expression)} ;`);
      context.railroad?.add({
        objectId: rule.id,
        type: "grammar-rule",
        line: lines.length,
        ordinal: index,
        captions: [String(rule.name), String(rule.expression)],
      });
      for (const row of objects.filter(
        (row) =>
          row.type !== "grammar-rule" &&
          (row.ruleId === rule.id || !("ruleId" in row)),
      )) {
        if (context.railroad?.rows.some((seen) => seen.objectId === row.id))
          continue;
        context.railroad?.add({
          objectId: row.id,
          type: row.type,
          line: lines.length,
          ordinal: context.railroad.rows.length,
          captions:
            row.type === "terminal"
              ? [String(row.value)]
              : row.type === "non-terminal"
                ? [String(row.name)]
                : row.type === "choice"
                  ? (row.alternatives as readonly string[])
                  : row.type === "grouping"
                    ? [String(row.label)]
                    : [String(row.minimum), String(row.maximum)],
        });
      }
    }
    return lines;
  },
};

function flowShape(shape: string, label: string, markdown: boolean): string {
  const text = inline(label);
  // Expanded attributes are YAML values: JSON quoting is valid here and keeps
  // literal quotes instead of leaking Mermaid's #quot; parser placeholders.
  const expanded = (token: string): string =>
    `@{ shape: ${token}, labelType: ${markdown ? "markdown" : "text"}, label: ${JSON.stringify(label)} }`;
  // Metadata defaults to Markdown in pinned FlowDB. Declare both branches;
  // never infer type from punctuation or wrap metadata labels in backticks.
  // Markdown uses YAML/JSON quoting to retain actual newlines and quotes.
  if (markdown) {
    const tokens: Readonly<Record<string, string>> = {
      rect: "rect",
      round: "rounded",
      stadium: "stadium",
      subprocess: "fr-rect",
      subroutine: "fr-rect",
      cylinder: "cyl",
      folder: "folder",
      person: "person",
      circle: "circle",
      ellipse: "circle",
      cloud: "cloud",
      diamond: "diam",
      hexagon: "hex",
      parallelogram: "lean-r",
      "parallelogram-alt": "lean-l",
      trapezoid: "trap-b",
      "trapezoid-alt": "trap-t",
      "flipped-triangle": "flip-tri",
      "notched-rectangle": "notch-rect",
      "notched-pentagon": "notch-pent",
      "tagged-document": "tag-doc",
      "lined-rectangle": "lin-rect",
      "filled-circle": "f-circ",
      fork: "fork",
      hourglass: "hourglass",
      bolt: "bolt",
      "sl-rect": "sl-rect",
      "cross-circ": "cross-circ",
      delay: "delay",
      "curv-trap": "curv-trap",
      "bow-rect": "bow-rect",
      "lin-cyl": "lin-cyl",
      bucket: "bucket",
      "lin-doc": "lin-doc",
      flag: "flag",
      docs: "docs",
      "st-rect": "st-rect",
      browser: "browser",
      console: "console",
      brace: "brace",
      "brace-r": "brace-r",
      braces: "braces",
      bang: "bang",
      datastore: "datastore",
      "div-rect": "div-rect",
      "win-pane": "win-pane",
      "tag-rect": "tag-rect",
      "double-circle": "dbl-circ",
      text: "text",
      start: "sm-circ",
      end: "fr-circ",
      document: "doc",
      "horizontal-cylinder": "h-cyl",
      triangle: "tri",
      asymmetric: "odd",
    };
    const token = Object.hasOwn(tokens, shape) ? tokens[shape] : undefined;
    if (!token) throw new Error("FLOWCHART_MARKDOWN_SHAPE_UNSUPPORTED");
    return expanded(token);
  }
  switch (shape) {
    case "start":
      return expanded("sm-circ");
    case "end":
      return expanded("fr-circ");
    case "text":
      return expanded("text");
    case "document":
      return expanded("doc");
    case "horizontal-cylinder":
      return expanded("h-cyl");
    case "folder":
      return expanded("folder");
    case "person":
      return expanded("person");
    case "cloud":
      return expanded("cloud");
    case "triangle":
      return expanded("tri");
    case "flipped-triangle":
      return expanded("flip-tri");
    case "notched-rectangle":
      return expanded("notch-rect");
    case "notched-pentagon":
      return expanded("notch-pent");
    case "tagged-document":
      return expanded("tag-doc");
    case "lined-rectangle":
      return expanded("lin-rect");
    case "fork":
      return expanded("fork");
    case "hourglass":
      return expanded("hourglass");
    case "bolt":
      return expanded("bolt");
    case "sl-rect":
      return expanded("sl-rect");
    case "cross-circ":
      return expanded("cross-circ");
    case "delay":
      return expanded("delay");
    case "curv-trap":
      return expanded("curv-trap");
    case "bow-rect":
      return expanded("bow-rect");
    case "lin-cyl":
      return expanded("lin-cyl");
    case "bucket":
      return expanded("bucket");
    case "lin-doc":
      return expanded("lin-doc");
    case "flag":
      return expanded("flag");
    case "docs":
      return expanded("docs");
    case "st-rect":
      return expanded("st-rect");
    case "browser":
      return expanded("browser");
    case "console":
      return expanded("console");
    case "brace":
      return expanded("brace");
    case "brace-r":
      return expanded("brace-r");
    case "braces":
      return expanded("braces");
    case "bang":
      return expanded("bang");
    case "datastore":
      return expanded("datastore");
    case "div-rect":
      return expanded("div-rect");
    case "win-pane":
      return expanded("win-pane");
    case "tag-rect":
      return expanded("tag-rect");
    case "filled-circle":
      return expanded("f-circ");
    case "diamond":
      return `{${text}}`;
    case "round":
      return `(${text})`;
    case "stadium":
      return `([${text}])`;
    case "subprocess":
    case "subroutine":
      return `[[${text}]]`;
    case "cylinder":
      return `[(${text})]`;
    case "ellipse":
    case "circle":
      return `((${text}))`;
    case "double-circle":
      return `(((${text})))`;
    case "asymmetric":
      return `>${text}]`;
    case "hexagon":
      return `{{${text}}}`;
    case "parallelogram":
      return `[/${text}/]`;
    case "parallelogram-alt":
      return expanded("lean-l");
    case "trapezoid":
      return expanded("trap-b");
    case "trapezoid-alt":
      return expanded("trap-t");
    default:
      return `[${text}]`;
  }
}

function flowArrow(
  lineType: string,
  endMarker: string,
  startMarker: string,
  minlen = 1,
): string {
  const markers = ["none", "arrow_point", "arrow_circle", "arrow_cross"];
  if (
    !markers.includes(startMarker) ||
    !markers.includes(endMarker) ||
    (startMarker !== "none" && startMarker !== endMarker)
  )
    throw new Error("FLOWCHART_ARROW_UNSUPPORTED");
  if (lineType === "invisible") {
    if (startMarker !== "none" || endMarker !== "none")
      throw new Error("FLOWCHART_ARROW_UNSUPPORTED");
    return "~".repeat(minlen + 2);
  }
  if (!["normal", "thick", "dashed", "dotted"].includes(lineType))
    throw new Error("FLOWCHART_ARROW_UNSUPPORTED");
  const dashed = lineType === "dashed" || lineType === "dotted";
  const head =
    endMarker === "arrow_cross"
      ? "x"
      : endMarker === "arrow_circle"
        ? "o"
        : ">";
  if (startMarker !== "none") {
    const tail =
      startMarker === "arrow_point"
        ? "<"
        : startMarker === "arrow_circle"
          ? "o"
          : "x";
    return `${tail}${dashed ? "-" + ".".repeat(minlen) + "-" : (lineType === "thick" ? "=" : "-").repeat(minlen + 1)}${head}`;
  }
  if (dashed)
    return `-${".".repeat(minlen)}-${endMarker === "none" ? "" : head}`;
  if (lineType === "thick")
    return (
      "=".repeat(minlen + (endMarker === "none" ? 2 : 1)) +
      (endMarker === "none" ? "" : head)
    );
  return (
    "-".repeat(minlen + (endMarker === "none" ? 2 : 1)) +
    (endMarker === "none" ? "" : head)
  );
}

/** 所有支持的家族 id（与 mermaid 1:1 对应）。 */
export const MERMAID_EXPORT_FAMILIES = Object.freeze(Object.keys(EMITTERS));

/**
 * 把 GraphJson 还原为 mermaid 文本。
 *
 * 输出当前语义内容及已确认的源内 Mermaid config。编辑器额外样式、像素布局、
 * 端口几何不会输出；config 保留不代表全部原生属性已完成保真。
 *
 * 默认 `universal`：连 mermaid 11.x 也能解析；`latest` 保留 12.x 才支持的
 * 写法（例如 architecture 的中文标签）。
 */
export function graphJsonToMermaid(
  graphJson: GraphJsonV1,
  options?: MermaidEmitOptions,
): string {
  return emitSource(graphJson, options).source;
}

/** Model commands must preserve the writer's exact failure, without returning source. */
export function assertMermaidRepresentable(
  graph: GraphJsonV1,
  options?: MermaidEmitOptions,
): void {
  graphJsonToMermaid(graph, options);
}

function emitSource(
  graphJson: GraphJsonV1,
  options?: MermaidEmitOptions,
  identity?: MermaidIdentityCollector,
  timeline?: TimelineEmissionCollector,
  gantt?: GanttEmissionCollector,
  quadrant?: QuadrantEmissionCollector,
  xychart?: XYChartEmissionCollector,
  sankey?: SankeyEmissionCollector,
  radar?: RadarEmissionCollector,
  packet?: PacketEmissionCollector,
  kanban?: KanbanEmissionCollector,
  treemap?: TreemapEmissionCollector,
  venn?: VennEmissionCollector,
  railroad?: RailroadEmissionCollector,
): { source: string; prefixLines: number } {
  // These dedicated editor slots have no Mermaid syntax and are never read by
  // any emitter. An unknown legacy base still blocks restoration, but must not
  // prevent exporting latest semantic content which does not consume that slot.
  graphJson = nativeFieldView(
    graphJson,
    (target) =>
      !(
        (target.scope === "component" &&
          ((target.path[0] === "layout" &&
            [
              "objectOffsets",
              "objectPositions",
              "contentScale",
              "shapeScale",
              "tree",
              "zIndex",
            ].includes(target.path[1]!)) ||
            (target.path[0] === "style" && target.path[1] === "objects") ||
            target.path[0] === "bounds" ||
            target.path[0] === "rotation")) ||
        // All 33 emitters and their semantic guards ignore these editor-shell
        // fields. Newly authored/resized entities have no native pixel width to
        // restore; saving is not a prerequisite for current semantic emission.
        // Scope matters: object business coordinates/dimensions, layout.direction,
        // ports, placement and source paint/config still require native evidence.
        // Unknown editor geometry must block restore, not latest-content emission.
        (target.scope === "document" &&
          target.path[0] === "page" &&
          ["width", "height"].includes(target.path[1]!)) ||
        (target.scope === "connection" &&
          (target.path[0] === "route" ||
            (target.path[0] === "data" &&
              ["labelDistance", "labelOffset", "canvasPortGeometry"].includes(
                target.path[1]!,
              ))))
      ),
  );
  if (
    graphJson.metadata.flowchartStyles !== undefined &&
    !validateGraphJsonV1(graphJson).valid
  )
    throw Error("FLOWCHART_AUTHOR_STYLES_INVALID");
  const family = String(
    (graphJson.metadata as unknown as Record<string, unknown> | undefined)
      ?.diagramType ?? "",
  );
  const root =
    graphJson.components.find(
      (component) =>
        component.placement?.parentId === null ||
        component.placement?.parentId === undefined,
    ) ?? graphJson.components[0];
  const emitter = EMITTERS[family];
  if (!emitter) {
    throw new Error("UNSUPPORTED_MERMAID: " + family);
  }
  // 12 才引入的图类型没有可在 11.x 渲染的等价写法，通用模式只能保持最新语法。
  const requested = options?.syntax ?? "universal";
  const syntax: MermaidSyntaxMode =
    requested === "universal" &&
    MERMAID_FAMILIES_ADDED_IN_12.has(family as never)
      ? "latest"
      : requested;
  // Product appearance is independent from the accepted source configuration.
  // Resolve it at the sole emission boundary so every native scene and export
  // sees the same palette without recording runtime colors as author facts.
  const diagramTheme =
    options?.includeDiagramTheme !== false
      ? resolveDiagramTheme(graphJson.metadata.diagramTheme)
      : undefined;
  const config = {
    ...(diagramTheme
      ? diagramThemeMermaidConfig(
          graphJson.metadata.mermaidConfig?.value,
          diagramTheme,
          graphJson.metadata.diagramType,
          graphJson,
        )
      : graphJson.metadata.mermaidConfig?.value),
  };
  if (family === "gitgraph") {
    const current = ofType(objectsOf(root), "options")[0];
    if (current) {
      const captured = config.gitGraph;
      const gitGraph: Record<string, JsonValue> = {
        ...(captured && typeof captured === "object" && !Array.isArray(captured)
          ? (captured as Readonly<Record<string, JsonValue>>)
          : {}),
      };
      for (const key of ["showBranches", "showCommitLabel"]) {
        if (typeof current[key] === "boolean") gitGraph[key] = current[key];
      }
      config.gitGraph = gitGraph;
    }
  }
  const sequenceLayoutEvents: number[] = [];
  const body = emitter(graphJson, root, {
    syntax,
    identity,
    timeline,
    gantt,
    quadrant,
    xychart,
    sankey,
    radar,
    packet,
    kanban,
    treemap,
    venn,
    railroad,
    sequenceLayoutEvents,
  });
  if (sequenceLayoutEvents.length)
    config.themeCSS =
      (typeof config.themeCSS === "string" ? config.themeCSS : "") +
      sequenceEmptyLayoutCss(sequenceLayoutEvents);
  // JSON is a YAML flow mapping. One frontmatter avoids two competing config
  // sources; escape YAML line separators so authored strings stay on one line.
  const frontmatter: string[] = [];
  const yamlString = (value: JsonValue): string =>
    JSON.stringify(value).replace(
      /[\u0085\u2028\u2029]/g,
      (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
    );
  if (Object.keys(config).length)
    frontmatter.push(`config: ${yamlString(config)}`);
  // These diagram titles are a current canonical author fact, not a replay of
  // imported source. Keep one YAML frontmatter with exact JSON string escaping.
  if (
    (family === "class" ||
      family === "requirement" ||
      family === "state" ||
      family === "flowchart") &&
    graphJson.metadata.title
  )
    frontmatter.push(`title: ${yamlString(graphJson.metadata.title)}`);
  const prefix = frontmatter.length ? ["---", ...frontmatter, "---"] : [];
  return {
    source: `${[...prefix, ...body].join("\n")}\n`,
    prefixLines: prefix.length,
  };
}
