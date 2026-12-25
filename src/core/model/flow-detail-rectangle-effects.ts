import { type FlowDetailRectanglePresentation } from "./flow-detail-rectangle-presentation.js";
import { flowDetailRectanglePath } from "../shapes/flow-detail-rectangle-geometry.js";

/** Target-local effect facts, pinned to insertLookDefs + Neo flow CSS. No
 * GraphJson, VectorStyle, SceneNode or public barrel acquires an effect field.
 * This is one SourceGraphic group, including tag paint and excluding labels. */
export interface FlowDetailRectangleEffects {
  readonly shadow?: {
    readonly dx: 4;
    readonly dy: 4;
    readonly deviation: 0;
    readonly color: "#000000";
    readonly opacity: 0.06;
    readonly x: -0.1;
    readonly y: -0.1;
    readonly width: 1.3;
    readonly height: 1.3;
  };
  readonly strokeGradient?: { readonly start: string; readonly stop: string };
}

let sequence = 0;

const scopes = new WeakMap<object, string>();

export function flowDetailRectangleResourceScope(owner: object): string {
  let scope = scopes.get(owner);
  if (!scope) {
    scope = `flow-detail-effect-${++sequence}`;
    scopes.set(owner, scope);
  }
  return scope;
}

export function flowDetailRectangleEffectResources(
  effect: FlowDetailRectangleEffects,
  scope: string,
) {
  return {
    shadowId: `${scope}-drop-shadow`,
    gradientId: `${scope}-gradient`,
    ...(effect.shadow ? { filter: `url(#${scope}-drop-shadow)` } : {}),
    ...(effect.strokeGradient ? { stroke: `url(#${scope}-gradient)` } : {}),
  };
}

export interface FlowDetailSvgElement {
  tagName: string;
  attrs?: Record<string, string | number>;
  children?: FlowDetailSvgElement[];
}

export function flowDetailRectangleEffectDefinitions(
  effect: FlowDetailRectangleEffects,
  scope: string,
): FlowDetailSvgElement {
  const ids = flowDetailRectangleEffectResources(effect, scope),
    children: FlowDetailSvgElement[] = [];
  if (effect.shadow)
    children.push({
      tagName: "filter",
      attrs: {
        id: ids.shadowId,
        x: "-10%",
        y: "-10%",
        width: "130%",
        height: "130%",
        filterUnits: "objectBoundingBox",
        primitiveUnits: "userSpaceOnUse",
      },
      children: [
        {
          tagName: "feDropShadow",
          attrs: {
            dx: 4,
            dy: 4,
            stdDeviation: 0,
            "flood-opacity": 0.06,
            "flood-color": "#000000",
          },
        },
      ],
    });
  if (effect.strokeGradient)
    children.push({
      tagName: "linearGradient",
      attrs: {
        id: ids.gradientId,
        gradientUnits: "objectBoundingBox",
        x1: "0%",
        y1: "0%",
        x2: "100%",
        y2: "0%",
      },
      children: [
        {
          tagName: "stop",
          attrs: {
            offset: "0%",
            "stop-color": effect.strokeGradient.start,
            "stop-opacity": 1,
          },
        },
        {
          tagName: "stop",
          attrs: {
            offset: "100%",
            "stop-color": effect.strokeGradient.stop,
            "stop-opacity": 1,
          },
        },
      ],
    });
  return {
    tagName: "defs",
    attrs: { "data-flow-detail-defs": scope },
    children,
  };
}

const xml = (v: string | number) =>
  String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

function serializeElement(element: FlowDetailSvgElement): string {
  return `<${element.tagName}${Object.entries(element.attrs ?? {})
    .map(([k, v]) => ` ${k}="${xml(v)}"`)
    .join(
      "",
    )}>${(element.children ?? []).map(serializeElement).join("")}</${element.tagName}>`;
}

// Mermaid's getStrokeDashArray defaults RoughSVG strokes to a solid zero pair.
// Keep that DOM spelling out of vector/PNG dash patterns and respect explicit none.
export function flowDetailRectangleSvgDash(
  presentation: FlowDetailRectanglePresentation,
  leaf: FlowDetailRectanglePresentation["leaves"][number],
): string {
  if (leaf.dashArray.length) return leaf.dashArray.join(" ");
  return leaf.primitive.layer === "stroke" &&
    presentation.provenance.compiled.strokeDasharray === undefined
    ? "0 0"
    : "none";
}

/** Label is intentionally not an argument: consumers append it as a sibling. */
export function serializeFlowDetailRectangleEffectPaint(
  presentation: FlowDetailRectanglePresentation,
  x: number,
  y: number,
  scope: string,
  opacity = 1,
): string {
  const effect = presentation.effect;
  if (!effect) throw Error("FLOW_DETAIL_EFFECT: missing effect");
  const resources = flowDetailRectangleEffectResources(effect, scope);
  const roles = presentation.leaves.some(
    (leaf) => leaf.primitive.role === "tag",
  )
    ? ["body", "tag"]
    : ["body"];
  const body = roles
    .map(
      (role) =>
        `<g data-flow-detail-part="${role}">` +
        presentation.leaves
          .filter((leaf) => leaf.primitive.role === role)
          .map((leaf) => {
            const part = leaf.primitive;
            const attrs = `data-flow-detail-layer="${part.layer}" fill="${xml(leaf.fill)}" stroke="${xml(resources.stroke ?? leaf.stroke)}" stroke-width="${leaf.strokeWidth}" fill-opacity="${leaf.fillOpacity}" stroke-opacity="${leaf.strokeOpacity}" stroke-linejoin="miter" stroke-miterlimit="4" stroke-linecap="butt" stroke-dasharray="${flowDetailRectangleSvgDash(presentation, leaf)}"`;
            return part.kind === "rect"
              ? `<rect x="${part.x}" y="${part.y}" width="${part.width}" height="${part.height}" ${attrs}/>`
              : `<path d="${flowDetailRectanglePath(part)}" fill-rule="${part.fillRule}" ${attrs}/>`;
          })
          .join("") +
        "</g>",
    )
    .join("");
  return `<g data-flow-detail-effect-container="${xml(scope)}" transform="translate(${x} ${y})">${serializeElement(flowDetailRectangleEffectDefinitions(effect, scope))}<g data-flow-detail-paint="${xml(scope)}"${resources.filter ? ` filter="${xml(resources.filter)}"` : ""} opacity="${opacity}">${body}</g></g>`;
}
