import { defineFamilySpec, ot, s, b, n, sl, r } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "venn",
  label: "Venn",
  editModel: "D",
  libraryGroup: { id: "venn", label: "高级组件" },
  objectTypes: Object.freeze([
    ot("title", {
      fields: Object.freeze([s("text")]),
      fixture: { text: "Team overlap" },
    }),
    ot("set", {
      fields: Object.freeze([
        s("label"),
        s("sourceId", { optional: true }),
        b("labelExplicit", { optional: true }),
        n("size", { optional: true, min: 0 }),
      ]),
      fixture: { label: "Frontend" },
    }),
    ot("union", {
      fields: Object.freeze([
        sl("setIds", { minItems: 2 }),
        s("label", { allowEmpty: true }),
        n("size", { optional: true, min: 0 }),
      ]),
      references: Object.freeze([
        r("setIds", Object.freeze(["set"]), { many: true }),
      ]),
      fixture: { setIds: Object.freeze(["set", "set"]), label: "APIs" },
    }),
    ot("pairwise-union", {
      fields: Object.freeze([
        sl("setIds", { minItems: 2, maxItems: 2 }),
        s("label", { allowEmpty: true }),
        n("size", { optional: true, min: 0 }),
      ]),
      references: Object.freeze([
        r("setIds", Object.freeze(["set"]), { many: true }),
      ]),
      fixture: { setIds: Object.freeze(["set", "set"]), label: "Buildable" },
    }),
    ot("higher-arity-union", {
      fields: Object.freeze([
        sl("setIds", { minItems: 3 }),
        s("label", { allowEmpty: true }),
        n("size", { optional: true, min: 0 }),
      ]),
      references: Object.freeze([
        r("setIds", Object.freeze(["set"]), { many: true }),
      ]),
      fixture: {
        setIds: Object.freeze(["set", "set", "set"]),
        label: "Ship it",
      },
    }),
    ot("text", {
      fields: Object.freeze([
        s("sourceId"),
        s("label", { optional: true, allowEmpty: true }),
        sl("sets", { minItems: 1 }),
      ]),
      fixture: {
        sourceId: "item",
        label: "Shared item",
        sets: Object.freeze(["Frontend"]),
      },
    }),
    ot("style", {
      fields: Object.freeze([
        sl("targets", { minItems: 1 }),
        sl("keys", { minItems: 1 }),
        sl("values", { minItems: 1 }),
      ]),
      fixture: {
        targets: Object.freeze(["Frontend"]),
        keys: Object.freeze(["fill"]),
        values: Object.freeze(["#2274a5"]),
      },
    }),
  ]),
});
