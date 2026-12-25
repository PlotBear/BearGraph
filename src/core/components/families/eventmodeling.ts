import { defineFamilySpec, ot, s, n, e, sl, r } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "eventmodeling",
  label: "Event Modeling",
  editModel: "C",
  libraryGroup: { id: "eventmodeling", label: "事件建模" },
  objectTypes: Object.freeze([
    ot("slice", {
      fields: Object.freeze([
        s("label", { editorOnly: true }),
        n("order", { integer: true, min: 0, editorOnly: true }),
      ]),
      fixture: { label: "Checkout", order: 0 },
    }),
    ot("time-frame", {
      fields: Object.freeze([
        s("label"),
        e(
          "kind",
          Object.freeze(["ui", "command", "event", "read-model", "processor"]),
          { editorOnly: true },
        ),
        e("frameKind", Object.freeze(["normal", "reset"]), {
          optional: true,
          editorOnly: true,
        }),
        s("entityLabel"),
        s("sliceId", { optional: true, editorOnly: true }),
        sl("sourceFrameIds", { maxItems: 1000 }),
        s("inlineData", { optional: true }),
        s("dataEntityId", {
          optional: true,
          reset: { category: "structure", policy: "preserve" },
        }),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([
        r("sourceFrameIds", Object.freeze(["time-frame"]), { many: true }),
        r("sliceId", Object.freeze(["slice"])),
        r("dataEntityId", Object.freeze(["data-entity"])),
      ]),
      fixture: {
        label: "01",
        kind: "ui",
        entityLabel: "CartUI",
        sourceFrameIds: [],
        order: 0,
      },
    }),
    ot("ui", {
      fields: Object.freeze([
        s("timeFrameId"),
        s("label"),
        s("namespace", { optional: true, editorOnly: true }),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([
        r("timeFrameId", Object.freeze(["time-frame"])),
      ]),
      fixture: { timeFrameId: "time-frame", label: "CartUI", order: 0 },
    }),
    ot("command", {
      fields: Object.freeze([
        s("timeFrameId"),
        s("label"),
        s("namespace", { optional: true, editorOnly: true }),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([
        r("timeFrameId", Object.freeze(["time-frame"])),
      ]),
      fixture: { timeFrameId: "time-frame", label: "AddItem", order: 0 },
    }),
    ot("event", {
      fields: Object.freeze([
        s("timeFrameId"),
        s("label"),
        s("namespace", { optional: true, editorOnly: true }),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([
        r("timeFrameId", Object.freeze(["time-frame"])),
      ]),
      fixture: { timeFrameId: "time-frame", label: "ItemAdded", order: 0 },
    }),
    ot("read-model", {
      fields: Object.freeze([
        s("timeFrameId"),
        s("label"),
        s("namespace", { optional: true, editorOnly: true }),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([
        r("timeFrameId", Object.freeze(["time-frame"])),
      ]),
      fixture: { timeFrameId: "time-frame", label: "Cart", order: 0 },
    }),
    ot("inline-data", {
      fields: Object.freeze([
        s("timeFrameId"),
        s("payload"),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([
        r("timeFrameId", Object.freeze(["time-frame"])),
      ]),
      fixture: {
        timeFrameId: "time-frame",
        payload: "description: string",
        order: 0,
      },
    }),
    ot("data-entity", {
      fields: Object.freeze([
        s("name", { reset: { category: "content", policy: "preserve" } }),
        s("payload", { reset: { category: "content", policy: "preserve" } }),
        e(
          "dataType",
          Object.freeze([
            "figma",
            "html",
            "jsobj",
            "json",
            "md",
            "salt",
            "text",
            "uri",
          ]),
          {
            optional: true,
            reset: { category: "structure", policy: "preserve" },
          },
        ),
        n("order", {
          integer: true,
          min: 0,
          reset: { category: "structure", policy: "preserve" },
        }),
      ]),
      fixture: {
        name: "CommandData",
        payload: "{\n  description: string\n}",
        order: 0,
      },
    }),
  ]),
});
