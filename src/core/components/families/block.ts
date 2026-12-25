import { defineFamilySpec, ot, s, sl, n, e, r } from "./schema-helpers.js";
import { BLOCK_SHAPES } from "../../domain/block-shapes.js";

export const familySpec = defineFamilySpec({
  family: "block",
  label: "Block",
  editModel: "C",
  libraryGroup: { id: "block", label: "块图" },
  objectTypes: Object.freeze([
    ot("block", {
      fields: Object.freeze([
        s("label"),
        sl("styles", { optional: true }),
        s("parentId", { optional: true }),
        s("unsupported", { optional: true, editorOnly: true }),
        n("columns", { integer: true, min: 1, optional: true }),
        e("shape", BLOCK_SHAPES, { optional: true }),
        sl("directions", { optional: true, minItems: 1 }),
      ]),
      references: Object.freeze([
        r("parentId", Object.freeze(["composite-group"])),
      ]),
      fixture: { label: "Start", columns: 3 },
    }),
    ot("spacer", {
      fields: Object.freeze([
        n("columns", { integer: true, min: 1 }),
        s("parentId", { optional: true }),
        s("unsupported", { optional: true, editorOnly: true }),
      ]),
      references: Object.freeze([
        r("parentId", Object.freeze(["composite-group"])),
      ]),
      fixture: { columns: 1 },
    }),
    ot("edge", {
      fields: Object.freeze([
        s("sourceId"),
        s("targetId"),
        s("unsupported", { optional: true, editorOnly: true }),
        s("label", { optional: true }),
      ]),
      references: Object.freeze([
        r("sourceId", Object.freeze(["block", "composite-group"])),
        r("targetId", Object.freeze(["block", "composite-group"])),
      ]),
      fixture: { sourceId: "block", targetId: "composite-group" },
    }),
    ot("columns", {
      fields: Object.freeze([n("count", { integer: true, min: -1 })]),
      fixture: { count: 3 },
    }),
    ot("composite-group", {
      fields: Object.freeze([
        s("label", { allowEmpty: true }),
        sl("styles", { optional: true }),
        s("parentId", { optional: true }),
        n("columns", { integer: true, min: -1, optional: true }),
        s("unsupported", { optional: true, editorOnly: true }),
      ]),
      references: Object.freeze([
        r("parentId", Object.freeze(["composite-group"])),
      ]),
      fixture: { label: "Group" },
    }),
  ]),
});
