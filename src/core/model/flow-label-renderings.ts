import {
  type FlowLabelRequest,
  type FlowLabelMeasurement,
  createFlowLabelRequest,
  validateFlowLabelMeasurement,
} from "./flow-label-measurement.js";
import {
  type FlowLabelDomTree,
  assertFlowLabelPureData,
  assertFlowLabelDomTree,
} from "./flow-label-dom-tree.js";
import {
  type FlowTaggedDocumentPlacement,
  assertFlowTaggedDocumentPlacement,
} from "./flow-tagged-document-placement.js";
import {
  type FlowTaggedDocumentPaint,
  assertFlowTaggedDocumentPaint,
  flowTaggedDocumentPaintSourceKey,
} from "./flow-tagged-document-paint.js";
import { type GraphJsonV1 } from "../domain/graph-json-v1/types.js";
import { flowchartLabelTypography } from "../shapes/flow-label-typography.js";
import { ptToPx } from "./v1/units.js";
import { flowLabelAuthorTextPaint } from "./flow-label-author-ink.js";
import { flowLabelThemeTextPaint } from "./flow-label-theme-ink.js";
import { flowTaggedDocumentLabelReference } from "../shapes/flow-tagged-document-label.js";
import {
  isFlowSampledContourShape,
  flowSampledContourFinalLabelTranslation,
} from "../shapes/flow-sampled-contour-geometry.js";
import {
  isFlowStorageDetailShape,
  flowStorageDetailLabelTranslation,
} from "../shapes/flow-storage-detail-geometry.js";
import { flowWindowLabelTranslation } from "../shapes/flow-window-geometry.js";
import {
  isFlowWaveStackShape,
  flowWaveStackLabelTranslation,
  flowWaveStackOptions,
} from "../shapes/flow-wave-stack-geometry.js";
import { flowSymbolFinalLabelTranslation } from "../shapes/flow-symbol-geometry.js";
import {
  isFlowDetailRectangleShape,
  flowDetailRectangleLabelTranslation,
  flowDetailRectangleFinalLabelTranslation,
} from "../shapes/flow-detail-rectangle-geometry.js";
import { flowNotchedPentagonLabelTranslation } from "../shapes/flow-notched-pentagon-label.js";
import { flowLinedRectangleLabelTranslation } from "../shapes/flow-lined-rectangle-label.js";
import { flowCardLabelTranslation } from "../shapes/flow-card-label.js";
import { flowFlippedTriangleLabelTranslation } from "../shapes/flow-flipped-triangle-label.js";

function fail(reason: string): never {
  throw new Error(`FLOW_LABEL_GRAPH: ${reason}`);
}

const record = (value: unknown): Readonly<Record<string, unknown>> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const canvasFlowLabelShapes = [
  "flipped-triangle",
  "notched-rectangle",
  "lined-rectangle",
  "notched-pentagon",
  "tagged-document",
  "datastore",
  "div-rect",
  "win-pane",
  "tag-rect",
  "sl-rect",
  "delay",
  "curv-trap",
  "bow-rect",
  "lin-cyl",
  "bucket",
  "lin-doc",
  "flag",
  "docs",
  "st-rect",
  "browser",
  "console",
  "comment",
  "brace-l",
  "brace",
  "brace-r",
  "braces",
  "bang",
] as const;

/** Restore exactly the pinned parser's entity markers to HTML entities, then
 * let the primitive request's text-only policy reject encoded markup/resources.
 * This does not decode HTML or mutate the canonical source label.
 */
function labelEntities(label: string): string {
  const restored = label.replace(
    /ﬂ°°(\d+)¶ß|ﬂ°(\w+)¶ß/g,
    (_marker, code: string | undefined, name: string | undefined) =>
      code === undefined ? `&${name};` : `&#${code};`,
  );
  if (/ﬂ°|¶ß/.test(restored)) fail("incomplete parser entity");
  return restored;
}

function htmlLabels(value: unknown): boolean {
  if (
    !["boolean", "string", "number"].includes(typeof value) ||
    (typeof value === "number" && !Number.isFinite(value))
  )
    fail("invalid htmlLabels config");
  return (
    value !== false &&
    !["false", "null", "0"].includes(String(value).trim().toLowerCase())
  );
}

function width(value: unknown, name: string, zero: boolean): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    (zero ? value < 0 : value <= 0)
  )
    fail(`invalid ${name}`);
  return value as number;
}

/** Independently verified flipped-triangle, Card, Lined Rectangle, Loop Limit and Tagged Document policies. Bounds are canvas
 * geometry, not Mermaid node.width. Other shapes have distinct minWidth and
 * placement policies and need independent evidence before joining.
 */
export function flowLabelRequestForComponent(
  graph: GraphJsonV1,
  componentId: string,
  presentationKey: string,
): FlowLabelRequest {
  return requestForComponent(
    graph,
    componentId,
    presentationKey,
    canvasFlowLabelShapes,
  );
}

function requestForComponent(
  graph: GraphJsonV1,
  componentId: string,
  presentationKey: string,
  shapes: readonly string[],
): FlowLabelRequest {
  if (
    graph.metadata.diagramType !== "flowchart" ||
    typeof componentId !== "string" ||
    !componentId ||
    typeof presentationKey !== "string" ||
    !presentationKey
  )
    fail("invalid graph or presentation owner");
  const matches = graph.components.filter((c) => c.id === componentId);
  if (matches.length !== 1) fail("missing or duplicate component");
  const component = matches[0]!;
  if (
    component.semanticFamily !== "flowchart" ||
    component.semanticKind !== "node" ||
    !shapes.includes(String(component.layout.nodeShape ?? component.data.shape))
  )
    fail("unverified component label policy");
  const data = component.data;
  if (
    typeof data.label !== "string" ||
    (Object.hasOwn(data, "labelType") &&
      data.labelType !== "text" &&
      data.labelType !== "markdown")
  )
    fail("invalid canonical label type");
  const config = record(graph.metadata.mermaidConfig?.value),
    flow = record(config.flowchart);
  const typography = flowchartLabelTypography(config);
  if (!typography) fail("font configuration requires an explicit usable font");
  const autoWrap =
    config.markdownAutoWrap === undefined ? true : config.markdownAutoWrap;
  const markdownAutoWrap =
    typeof autoWrap === "boolean"
      ? autoWrap
      : fail("invalid markdownAutoWrap config");
  const pointSize =
    component.style.text?.fontSizePt ?? graph.theme.text.fontSizePt;
  if (
    typeof pointSize !== "number" ||
    !Number.isFinite(pointSize) ||
    pointSize <= 0
  )
    fail("invalid canonical point font size");
  return createFlowLabelRequest({
    label: labelEntities(data.label as string),
    labelType: data.labelType === "markdown" ? "markdown" : "text",
    presentationKey: JSON.stringify([
      "flow-graph-component-v1",
      presentationKey,
      componentId,
    ]),
    ...typography,
    fontSize: ptToPx(pointSize),
    useHtmlLabels: htmlLabels(config.htmlLabels ?? flow.htmlLabels ?? true),
    wrappingWidth: width(
      flow.wrappingWidth === undefined ? 120 : flow.wrappingWidth,
      "wrappingWidth",
      false,
    ),
    // The explosion outline supplies its own padding. Measure the actual text
    // rather than fitting a 120px spacer into a small, saved node.
    minWidth: width(
      flow.minNodeWidth === undefined
        ? (component.layout.nodeShape ?? data.shape) === "bang"
          ? 0
          : 120
        : flow.minNodeWidth,
      "minNodeWidth",
      true,
    ),
    markdownAutoWrap,
    authorTextPaint: flowLabelAuthorTextPaint(graph, componentId),
    themeTextPaint: flowLabelThemeTextPaint(config),
  });
}

export interface FlowLabelDomEntry {
  readonly request: FlowLabelRequest;
  readonly measurement: FlowLabelMeasurement;
  readonly tree: FlowLabelDomTree;
  readonly placement?: FlowTaggedDocumentPlacement;
  /** Optional for legacy label-only snapshots; absence never certifies body paint. */
  readonly bodyPaint?: FlowTaggedDocumentPaint;
}

export function flowLabelDomTranslation(
  height: number,
  entry: Pick<FlowLabelDomEntry, "request" | "measurement" | "placement">,
  config?: unknown,
  shape = "flipped-triangle",
  targetWidth?: number,
): Readonly<{ x: number; y: number }> {
  if (!Number.isFinite(height) || height <= 0)
    snapshotFail("invalid target height");
  if (shape === "tagged-document") {
    assertFlowTaggedDocumentPlacement(
      entry.request,
      entry.measurement,
      config,
      entry.placement,
    );
    const r = flowTaggedDocumentLabelReference(entry.measurement.bbox, config),
      b = entry.placement.bounds;
    return {
      x: r.labelOrigin.x - b.x - b.width / 2,
      y: r.labelOrigin.y - b.y - b.height / 2,
    };
  }
  if (isFlowSampledContourShape(shape)) {
    if (
      typeof targetWidth !== "number" ||
      !Number.isFinite(targetWidth) ||
      targetWidth <= 0
    )
      snapshotFail("sampled contour requires final target width");
    return flowSampledContourFinalLabelTranslation(
      shape,
      targetWidth,
      height,
      entry.measurement.bbox,
      entry.request.useHtmlLabels,
    );
  }
  if (isFlowStorageDetailShape(shape)) {
    if (
      typeof targetWidth !== "number" ||
      !Number.isFinite(targetWidth) ||
      targetWidth <= 0
    )
      snapshotFail("storage width required");
    const p = flowStorageDetailLabelTranslation(
      shape,
      targetWidth,
      height,
      entry.measurement.bbox,
    );
    return { x: p.x - targetWidth / 2, y: p.y - height / 2 };
  }
  if (shape === "browser" || shape === "console") {
    if (entry.placement !== undefined)
      snapshotFail("unexpected window placement");
    const p = flowWindowLabelTranslation(
      shape,
      0,
      height,
      entry.measurement.bbox,
    );
    return { x: p.x, y: p.y - height / 2 };
  }
  if (entry.placement !== undefined) snapshotFail("unexpected shape placement");
  if (shape === "sl-rect" || isFlowWaveStackShape(shape)) {
    if (
      typeof targetWidth !== "number" ||
      !Number.isFinite(targetWidth) ||
      targetWidth <= 0
    )
      snapshotFail("authored label width required");
    return shape === "sl-rect"
      ? flowSymbolFinalLabelTranslation(
          shape,
          targetWidth,
          height,
          entry.measurement.bbox,
          config,
        )!
      : flowWaveStackLabelTranslation(
          shape,
          targetWidth,
          height,
          entry.measurement.bbox,
          {
            ...flowWaveStackOptions(config),
            useHtmlLabels: entry.request.useHtmlLabels,
          },
        );
  }
  if (isFlowDetailRectangleShape(shape))
    return targetWidth === undefined
      ? flowDetailRectangleLabelTranslation(
          shape,
          entry.measurement.bbox,
          config,
          entry.request.useHtmlLabels,
        )
      : flowDetailRectangleFinalLabelTranslation(
          shape,
          targetWidth,
          height,
          entry.measurement.bbox,
          config,
          entry.request.useHtmlLabels,
        );
  if (shape === "notched-pentagon")
    return flowNotchedPentagonLabelTranslation(
      entry.measurement.bbox,
      entry.request.useHtmlLabels,
    );
  if (shape === "lined-rectangle")
    return flowLinedRectangleLabelTranslation(entry.measurement.bbox);
  if (shape === "notched-rectangle")
    return flowCardLabelTranslation(
      entry.measurement.bbox,
      entry.request.useHtmlLabels,
    );
  if (shape !== "flipped-triangle")
    snapshotFail("unverified component label placement");
  return flowFlippedTriangleLabelTranslation(
    height,
    entry.measurement.bbox,
    config,
  );
}

export interface FlowLabelDomSnapshotData {
  readonly presentationKey: string;
  readonly revision: number;
  readonly generation: number;
  readonly entries: Readonly<Record<string, FlowLabelDomEntry>>;
}

/** Pure, target-local capture; does not authenticate a live owner or font file. */
export interface FlowLabelDomSnapshot extends FlowLabelDomSnapshotData {
  readonly kind: "flow-label-dom-snapshot-v1";
  readonly graphKey: string;
}

export function flowLabelComponentIds(graph: GraphJsonV1): readonly string[] {
  return graph.components
    .filter(
      (c) =>
        c.semanticFamily === "flowchart" &&
        c.semanticKind === "node" &&
        [
          "flipped-triangle",
          "notched-rectangle",
          "lined-rectangle",
          "notched-pentagon",
          "tagged-document",
          "datastore",
          "div-rect",
          "win-pane",
          "tag-rect",
          "sl-rect",
          "delay",
          "curv-trap",
          "bow-rect",
          "lin-cyl",
          "bucket",
          "lin-doc",
          "flag",
          "docs",
          "st-rect",
          "browser",
          "console",
          "brace",
          "brace-r",
          "braces",
          "bang",
        ].includes(String(c.layout.nodeShape ?? c.data.shape)),
    )
    .map((c) => c.id);
}

const snapshotFail: (reason: string) => never = (reason: string): never => {
  throw new Error(`FLOW_LABEL_SNAPSHOT: ${reason}`);
};

const exact = (value: object, expected: readonly string[]): void => {
  const keys = Object.keys(value);
  if (
    keys.length !== expected.length ||
    keys.some((k) => !expected.includes(k))
  )
    snapshotFail("unexpected fields");
};

export function assertFlowLabelDomSnapshot(
  graph: GraphJsonV1,
  snapshot: FlowLabelDomSnapshot,
): void {
  assertFlowLabelPureData(snapshot);
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot))
    snapshotFail("missing snapshot");
  exact(snapshot, [
    "kind",
    "graphKey",
    "presentationKey",
    "revision",
    "generation",
    "entries",
  ]);
  if (
    snapshot.kind !== "flow-label-dom-snapshot-v1" ||
    snapshot.graphKey !== JSON.stringify(graph) ||
    !snapshot.presentationKey ||
    typeof snapshot.presentationKey !== "string" ||
    !Number.isSafeInteger(snapshot.revision) ||
    snapshot.revision < 0 ||
    !Number.isSafeInteger(snapshot.generation) ||
    snapshot.generation < 0 ||
    !snapshot.entries ||
    typeof snapshot.entries !== "object" ||
    Array.isArray(snapshot.entries)
  )
    snapshotFail("stale or invalid source context");
  const ids = flowLabelComponentIds(graph);
  if (
    new Set(ids).size !== ids.length ||
    Object.keys(snapshot.entries).length !== ids.length
  )
    snapshotFail("incomplete or extraneous entries");
  for (const id of ids) {
    if (!Object.hasOwn(snapshot.entries, id)) snapshotFail("missing component");
    const entry = snapshot.entries[id]!;
    if (!entry || typeof entry !== "object" || Array.isArray(entry))
      snapshotFail("invalid entry");
    const source = graph.components.find((c) => c.id === id)!,
      shape = String(source.layout.nodeShape ?? source.data.shape);
    exact(
      entry,
      shape === "tagged-document"
        ? [
            "request",
            "measurement",
            "tree",
            "placement",
            ...(Object.hasOwn(entry, "bodyPaint") ? ["bodyPaint"] : []),
          ]
        : ["request", "measurement", "tree"],
    );
    const expected = flowLabelRequestForComponent(
      graph,
      id,
      snapshot.presentationKey,
    );
    if (!entry.request || typeof entry.request !== "object")
      snapshotFail("missing request");
    exact(entry.request, Object.keys(expected));
    if (
      Object.entries(expected).some(
        ([k, v]) => entry.request[k as keyof FlowLabelRequest] !== v,
      )
    )
      snapshotFail("stale component request");
    validateFlowLabelMeasurement(expected, entry.measurement);
    if (shape === "tagged-document")
      assertFlowTaggedDocumentPlacement(
        expected,
        entry.measurement,
        graph.metadata.mermaidConfig?.value,
        entry.placement,
      );
    if (Object.hasOwn(entry, "bodyPaint"))
      assertFlowTaggedDocumentPaint(
        entry.bodyPaint,
        flowTaggedDocumentPaintSourceKey(graph, id),
        entry.placement,
      );
    assertFlowLabelDomTree(entry.tree, expected.useHtmlLabels);
    if (
      expected.useHtmlLabels &&
      (entry.tree.attributes.width !== String(entry.measurement.bbox.width) ||
        entry.tree.attributes.height !== String(entry.measurement.bbox.height))
    )
      snapshotFail("HTML dimensions differ from effective bbox");
  }
}
