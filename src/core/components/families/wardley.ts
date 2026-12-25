import {
  defineFamilySpec,
  ot,
  s,
  n,
  b,
  e,
  sl,
  nl,
  r,
} from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "wardley",
  label: "Wardley",
  editModel: "C",
  libraryGroup: { id: "wardley", label: "Wardley" },
  objectTypes: Object.freeze([
    ot("anchor", {
      fields: Object.freeze([
        s("label"),
        n("visibility", {
          min: 0,
          max: 1,
          reset: { category: "content", policy: "preserve" },
        }),
        n("evolution", {
          min: 0,
          max: 1,
          reset: { category: "content", policy: "preserve" },
        }),
      ]),
      fixture: { label: "Business", visibility: 0.95, evolution: 0.63 },
    }),
    ot("component", {
      fields: Object.freeze([
        s("label"),
        n("visibility", {
          min: 0,
          max: 1,
          reset: { category: "content", policy: "preserve" },
        }),
        n("evolution", {
          min: 0,
          max: 1,
          reset: { category: "content", policy: "preserve" },
        }),
        b("inertia", { optional: true }),
        n("labelOffsetX", {
          optional: true,
          integer: true,
          reset: { category: "content", policy: "preserve" },
        }),
        n("labelOffsetY", {
          optional: true,
          integer: true,
          reset: { category: "content", policy: "preserve" },
        }),
        e(
          "sourceStrategy",
          Object.freeze(["build", "buy", "outsource", "market"]),
          {
            optional: true,
            editorOnly: true,
            reset: { category: "content", policy: "preserve" },
          },
        ),
      ]),
      fixture: { label: "Cup of Tea", visibility: 0.79, evolution: 0.61 },
    }),
    ot("map-size", {
      fields: Object.freeze([
        n("width", { min: 1, integer: true }),
        n("height", { min: 1, integer: true }),
      ]),
      fixture: { width: 1100, height: 800 },
    }),
    ot("evolution-axis", {
      fields: Object.freeze([
        sl("stages", { minItems: 2 }),
        nl("boundaries", { min: 0, max: 1 }),
      ]),
      fixture: {
        stages: ["Genesis", "Custom", "Product", "Commodity"],
        boundaries: [0.25, 0.5, 0.75, 1],
      },
    }),
    ot("annotations-box", {
      fields: Object.freeze([
        n("visibility", { min: 0, max: 1 }),
        n("evolution", { min: 0, max: 1 }),
      ]),
      fixture: { visibility: 0.1, evolution: 0.2 },
    }),
    ot("annotation", {
      fields: Object.freeze([
        n("number", { min: 0, integer: true }),
        n("visibility", { min: 0, max: 1 }),
        n("evolution", { min: 0, max: 1 }),
        s("text"),
      ]),
      fixture: {
        number: 1,
        visibility: 0.7,
        evolution: 0.8,
        text: "User touchpoints",
      },
    }),
    ot("accelerator", {
      fields: Object.freeze([
        s("name"),
        n("visibility", { min: 0, max: 1 }),
        n("evolution", { min: 0, max: 1 }),
      ]),
      fixture: { name: "Cloud Native", visibility: 0.2, evolution: 0.85 },
    }),
    ot("deaccelerator", {
      fields: Object.freeze([
        s("name"),
        n("visibility", { min: 0, max: 1 }),
        n("evolution", { min: 0, max: 1 }),
      ]),
      fixture: { name: "Legacy Data", visibility: 0.45, evolution: 0.35 },
    }),
    ot("dependency", {
      fields: Object.freeze([
        s("sourceId"),
        s("targetId"),
        s("label", {
          optional: true,
          editorOnly: true,
          reset: { category: "content", policy: "preserve" },
        }),
        b("dashed", { optional: true, editorOnly: true }),
        e("flow", Object.freeze(["forward", "backward", "bidirectional"]), {
          optional: true,
          editorOnly: true,
        }),
      ]),
      references: Object.freeze([
        r("sourceId", Object.freeze(["anchor", "component"])),
        r("targetId", Object.freeze(["anchor", "component"])),
      ]),
      fixture: { sourceId: "anchor", targetId: "component" },
    }),
    ot("evolution", {
      fields: Object.freeze([
        s("componentId"),
        n("target", { min: 0, max: 1 }),
      ]),
      references: Object.freeze([
        r("componentId", Object.freeze(["component"])),
      ]),
      fixture: { componentId: "component", target: 0.62 },
    }),
    ot("note", {
      fields: Object.freeze([
        s("text"),
        n("visibility", {
          min: 0,
          max: 1,
          reset: { category: "content", policy: "preserve" },
        }),
        n("evolution", {
          min: 0,
          max: 1,
          reset: { category: "content", policy: "preserve" },
        }),
      ]),
      fixture: {
        text: "Standardizing power",
        visibility: 0.3,
        evolution: 0.49,
      },
    }),
    ot("pipeline", {
      fields: Object.freeze([
        s("parentId"),
        sl("componentIds", { minItems: 1 }),
      ]),
      references: Object.freeze([
        r("parentId", Object.freeze(["anchor", "component"])),
        r("componentIds", Object.freeze(["component"]), { many: true }),
      ]),
      fixture: { parentId: "component", componentIds: ["component"] },
    }),
  ]),
});
