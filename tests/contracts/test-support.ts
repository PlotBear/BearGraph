import type { GraphJsonV1 } from "../../src/core/domain/graph-json-v1/types.js";
export function createDomainTestSupport() {
  return { VALID_FLOWCHART: structuredClone(FLOWCHART_DOCUMENT) };
}
const FLOWCHART_DOCUMENT: GraphJsonV1 = {
  format: "beargraph",
  schemaVersion: 1,
  id: "doc-single-flowchart",
  page: { width: 1200, height: 800 },
  metadata: {
    diagramType: "flowchart",
    title: "费用审批流程",
    description: "A single-type flowchart with two connected process nodes.",
    accessibility: { name: "费用审批流程" },
    inputs: [
      {
        format: "beargraph",
        version: "12.2.0",
        family: "flowchart",
        entrypoint: "flowchart",
      },
    ],
  },
  libraries: {
    core: { package: "basic", version: "1.0.0" },
  },
  theme: {
    tokens: { background: "#ffffff" },
    text: { fontSizePt: 12 },
  },
  components: [
    {
      id: "step-1",
      kind: "flowchart.node",
      semanticFamily: "flowchart",
      semanticKind: "node",
      version: 1,
      libraryRef: "core",
      placement: { parentId: null, order: 0, mode: "free" },
      bounds: { x: 80, y: 180, width: 180, height: 80 },
      data: { label: "提交申请", shape: "rect" },
      layout: { sourceOrigin: "step-1" },
      style: { text: { fontSizePt: 12 } },
      ports: [
        {
          id: "out",
          bind: { scope: "component" },
          position: { side: "right", offset: 0.5 },
        },
      ],
    },
    {
      id: "step-2",
      kind: "flowchart.node",
      semanticFamily: "flowchart",
      semanticKind: "node",
      version: 1,
      libraryRef: "core",
      placement: { parentId: null, order: 1, mode: "free" },
      bounds: { x: 360, y: 180, width: 180, height: 80 },
      data: { label: "审核费用", shape: "diamond" },
      layout: { sourceOrigin: "step-2" },
      style: { text: { fontSizePt: 12 } },
      ports: [
        {
          id: "in",
          bind: { scope: "component" },
          position: { side: "left", offset: 0.5 },
        },
        {
          id: "out",
          bind: { scope: "component" },
          position: { side: "right", offset: 0.5 },
        },
      ],
    },
    {
      id: "step-3",
      kind: "flowchart.node",
      semanticFamily: "flowchart",
      semanticKind: "node",
      version: 1,
      libraryRef: "core",
      placement: { parentId: null, order: 2, mode: "free" },
      bounds: { x: 640, y: 180, width: 180, height: 80 },
      data: { label: "完成审批", shape: "stadium" },
      layout: { sourceOrigin: "step-3" },
      style: { text: { fontSizePt: 12 } },
      ports: [],
    },
  ],
  connections: [
    {
      id: "flow-link-1",
      kind: "connection.flow",
      semanticFamily: "flowchart",
      semanticKind: "edge",
      version: 1,
      libraryRef: "core",
      ownerId: null,
      source: { componentId: "step-1", portId: "out" },
      target: { componentId: "step-2", portId: "in" },
      data: { label: "提交" },
      route: { mode: "orthogonal" },
      style: {},
    },
  ],
  assets: [],
};
