import { defineFamilySpec, ot, s, e, sl, r } from "./schema-helpers.js";

/**
 * Agentflow 官方词汇（mermaid.js.org/syntax/agentflow.html, v12.0.0+）。
 *
 * 事实基线：
 * - 形状：task→roundedRect、tool→subroutine、input→lean-right、
 *   decision→diamond、refdoc→lin-doc、action→hexagon
 * - 边：`-->` sequence、`-.-` reference、`--x` failure（三种语义不同的箭头）
 * - 容器：`flow … end` 可嵌套；`global … end` 只为共享节点归类、不渲染
 * - 折叠：`@{ view: "collapsed" }`
 * - 元数据：shape / label / view / algorithm / curve 由 mermaid 消费，
 *   description / instruction / model / params / returns / value / example /
 *   connectorRef 为约定词表（未知键也必须透传，这里用固定字段承载常用项）
 * - connector：`connector id["label"]` + `@{ protocol, endpoint }`
 *
 * 端口（sourcePort/targetPort）不是 mermaid 语法，而是编辑器为「连线必须落在
 * 真实连接桩上」保留的几何事实（R28/R29）；导出 mermaid 时自然丢弃。
 */
export const AGENTFLOW_SHAPES = Object.freeze([
  "task",
  "tool",
  "input",
  "decision",
  "refdoc",
  "action",
] as const);

export const AGENTFLOW_DIRECTIONS = Object.freeze([
  "TB",
  "TD",
  "BT",
  "LR",
  "RL",
] as const);

const ENDPOINT_TYPES = Object.freeze([
  "flow-container",
  "task-node",
  "typed-shapes",
  "action-node",
  "connector",
]);

const PORTS = Object.freeze(["left", "right", "top", "bottom"] as const);

const labelType = e("labelType", Object.freeze(["text", "markdown"]), {
  optional: true,
});

const authorStyles = Object.freeze([
  sl("classes", { optional: true }),
  sl("styles", { optional: true }),
]);

const nodeMetadata = Object.freeze([
  s("description", { optional: true }),
  s("instruction", { optional: true }),
  s("model", { optional: true }),
  s("params", { optional: true }),
  s("returns", { optional: true }),
  s("value", { optional: true }),
  s("example", { optional: true }),
  s("connectorRef", { optional: true }),
]);

const edgeFields = Object.freeze([
  s("sourceId"),
  s("targetId"),
  s("label", { optional: true, allowEmpty: true }),
  labelType,
  ...authorStyles,
  s("curve", { optional: true }),
  e("sourcePort", PORTS, { optional: true }),
  e("targetPort", PORTS, { optional: true }),
]);

export const familySpec = defineFamilySpec({
  family: "agentflow",
  label: "Agentflow",
  editModel: "C",
  libraryGroup: { id: "agentflow", label: "Agentflow" },
  objectTypes: Object.freeze([
    ot("flow-container", {
      fields: Object.freeze([
        s("label", { allowEmpty: true }),
        labelType,
        ...authorStyles,
        // Presence retains an official same-ID vertex, even with no classes.
        sl("vertexClasses", { optional: true }),
        // Absence is meaningful: Mermaid chooses independent child graph
        // direction. Never copy the root direction into this field.
        e("direction", AGENTFLOW_DIRECTIONS, { optional: true }),
        // 嵌套：官方允许 flow 套 flow，父级用 containerId 指回去。
        s("containerId", { optional: true }),
        // view: collapsed 折叠成单个汇总节点，连线保留。
        e("view", Object.freeze(["expanded", "collapsed"]), { optional: true }),
        // 容器级 ELK 算法（官方 `@{ algorithm: "elk.rectpacking" }`）。
        s("algorithm", { optional: true }),
        s("instruction", { optional: true }),
        s("model", { optional: true }),
      ]),
      references: Object.freeze([
        r("containerId", Object.freeze(["flow-container"])),
      ]),
      fixture: { label: "Review Agent", direction: "TB", view: "expanded" },
    }),
    ot("task-node", {
      fields: Object.freeze([
        s("label", { allowEmpty: true }),
        labelType,
        ...authorStyles,
        e("shape", AGENTFLOW_SHAPES),
        s("containerId", { optional: true }),
        ...nodeMetadata,
      ]),
      references: Object.freeze([
        r("containerId", Object.freeze(["flow-container"])),
      ]),
      fixture: {
        label: "Analyse diff",
        shape: "task",
        containerId: "flow-container",
      },
    }),
    ot("edge", {
      fields: Object.freeze([
        ...edgeFields,
        e("lineStyle", Object.freeze(["solid", "dashed"]), { optional: true }),
      ]),
      references: Object.freeze([
        r("sourceId", ENDPOINT_TYPES),
        r("targetId", ENDPOINT_TYPES),
      ]),
      fixture: {
        sourceId: "task-node",
        targetId: "task-node",
        lineStyle: "solid",
      },
    }),
    ot("typed-shapes", {
      fields: Object.freeze([
        s("label", { allowEmpty: true }),
        labelType,
        ...authorStyles,
        e("shape", AGENTFLOW_SHAPES),
        s("containerId", { optional: true }),
        ...nodeMetadata,
      ]),
      references: Object.freeze([
        r("containerId", Object.freeze(["flow-container"])),
      ]),
      fixture: { label: "Tone of voice", shape: "refdoc" },
    }),
    ot("reference-edge", {
      fields: Object.freeze([...edgeFields]),
      references: Object.freeze([
        r("sourceId", ENDPOINT_TYPES),
        r("targetId", ENDPOINT_TYPES),
      ]),
      fixture: { sourceId: "task-node", targetId: "typed-shapes" },
    }),
    ot("failure-edge", {
      fields: Object.freeze([...edgeFields]),
      references: Object.freeze([
        r("sourceId", ENDPOINT_TYPES),
        r("targetId", ENDPOINT_TYPES),
      ]),
      fixture: { sourceId: "task-node", targetId: "task-node" },
    }),
    ot("action-node", {
      fields: Object.freeze([
        s("label", { allowEmpty: true }),
        labelType,
        ...authorStyles,
        s("containerId", { optional: true }),
        ...nodeMetadata,
      ]),
      references: Object.freeze([
        r("containerId", Object.freeze(["flow-container"])),
      ]),
      fixture: { label: "Publish", containerId: "flow-container" },
    }),
    ot("connector", {
      fields: Object.freeze([
        s("label"),
        ...authorStyles,
        s("containerId", { optional: true }),
        s("protocol", { optional: true }),
        s("endpoint", { optional: true }),
        s("description", { optional: true }),
      ]),
      references: Object.freeze([
        r("containerId", Object.freeze(["flow-container"])),
      ]),
      fixture: {
        label: "GitHub API",
        protocol: "http",
        endpoint: "https://api.github.com",
      },
    }),
    ot("nested-edge", {
      fields: Object.freeze([
        ...edgeFields,
        s("containerId", { optional: true }),
      ]),
      references: Object.freeze([
        r("sourceId", ENDPOINT_TYPES),
        r("targetId", ENDPOINT_TYPES),
        r("containerId", Object.freeze(["flow-container"])),
      ]),
      fixture: {
        sourceId: "action-node",
        targetId: "task-node",
        containerId: "flow-container",
      },
    }),
    // Official declarations, not visible graph primitives or palette items.
    ot("class-definition", {
      fields: Object.freeze([s("className"), sl("styles", { minItems: 1 })]),
      fixture: { className: "accent", styles: ["fill:#fff", "color:#123"] },
    }),
    ot("edge-defaults", {
      fields: Object.freeze([
        sl("styles", { optional: true }),
        s("curve", { optional: true }),
      ]),
      fixture: { styles: ["stroke:#345"] },
    }),
  ]),
});
