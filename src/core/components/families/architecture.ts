import { defineFamilySpec, ot, s, r, e, b, sl, n } from "./schema-helpers.js";

const edgeFields = [
  s("sourceId"),
  s("targetId"),
  s("label", { optional: true, allowEmpty: true }),
  e("sourceSide", ["L", "R", "T", "B"], { optional: true }),
  e("targetSide", ["L", "R", "T", "B"], { optional: true }),
  b("sourceArrow", { optional: true }),
  b("targetArrow", { optional: true }),
  b("sourceGroup", { optional: true }),
  b("targetGroup", { optional: true }),
];

export const familySpec = defineFamilySpec({
  family: "architecture",
  label: "Architecture",
  editModel: "C",
  libraryGroup: { id: "architecture", label: "架构图" },
  objectTypes: Object.freeze([
    ot("group", {
      fields: Object.freeze([
        s("label", { allowEmpty: true }),
        s("icon", { optional: true }),
        s("groupId", { optional: true }),
      ]),
      references: Object.freeze([r("groupId", ["group"])]),
      fixture: { label: "Cloud", icon: "cloud" },
    }),
    ot("service", {
      fields: Object.freeze([
        s("label", { allowEmpty: true }),
        e(
          "serviceKind",
          Object.freeze(["server", "database", "cloud", "disk", "internet"]),
          { optional: true },
        ),
        s("icon", { optional: true }),
        s("iconText", { optional: true, allowEmpty: true }),
        s("groupId", { optional: true }),
      ]),
      references: Object.freeze([r("groupId", Object.freeze(["group"]))]),
      fixture: { label: "Gateway", serviceKind: "server", groupId: "group" },
    }),
    ot("edge", {
      fields: Object.freeze(edgeFields),
      references: Object.freeze([
        r(
          "sourceId",
          Object.freeze(["service", "database-service", "junction"]),
        ),
        r(
          "targetId",
          Object.freeze(["service", "database-service", "junction"]),
        ),
      ]),
      fixture: { sourceId: "junction", targetId: "service" },
    }),
    ot("database-service", {
      fields: Object.freeze([
        s("label", { allowEmpty: true }),
        s("groupId", { optional: true }),
      ]),
      references: Object.freeze([r("groupId", Object.freeze(["group"]))]),
      fixture: { label: "Store", groupId: "group" },
    }),
    ot("directed-edge", {
      fields: Object.freeze([
        ...edgeFields,
        e("direction", Object.freeze(["left", "right", "top", "bottom"]), {
          optional: true,
        }),
      ]),
      references: Object.freeze([
        r(
          "sourceId",
          Object.freeze(["service", "database-service", "junction"]),
        ),
        r(
          "targetId",
          Object.freeze(["service", "database-service", "junction"]),
        ),
      ]),
      fixture: {
        sourceId: "service",
        targetId: "database-service",
        direction: "right",
      },
    }),
    ot("junction", {
      fields: Object.freeze([s("groupId", { optional: true })]),
      references: Object.freeze([r("groupId", Object.freeze(["group"]))]),
      fixture: {},
    }),
    ot("alignment", {
      fields: Object.freeze([
        e("direction", Object.freeze(["row", "column"]), {
          reset: { category: "structure", policy: "preserve" },
        }),
        sl("memberIds", {
          minItems: 2,
          reset: { category: "structure", policy: "preserve" },
        }),
        n("order", {
          integer: true,
          min: 0,
          reset: { category: "structure", policy: "preserve" },
        }),
      ]),
      references: Object.freeze([
        r(
          "memberIds",
          Object.freeze(["service", "database-service", "junction"]),
          { many: true },
        ),
      ]),
      fixture: {
        direction: "column",
        memberIds: ["service", "database-service"],
        order: 0,
      },
    }),
  ]),
});
