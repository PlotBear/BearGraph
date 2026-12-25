import { defineFamilySpec, ot, s, b, r, sl } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "er",
  label: "ER",
  editModel: "N",
  libraryGroup: { id: "er", label: "ER 图" },
  objectTypes: Object.freeze([
    ot("entity", {
      fields: Object.freeze([s("label")]),
      fixture: { label: "CUSTOMER" },
    }),
    ot("attribute", {
      fields: Object.freeze([
        s("entityId"),
        s("name"),
        s("dataType"),
        // Mermaid ER 官方语法支持属性注释：`string name "姓名"`，
        // 官方 parser 会产出 attribute.comment。此前注册表没声明该字段，
        // 导致带注释的合法 ER 文档被 UNKNOWN_FIELD 拒绝（T55 反向缺口）。
        s("comment", { optional: true }),
        b("primaryKey"),
        b("foreignKey"),
        b("uniqueKey", { optional: true }),
        b("nullable", { optional: true }),
      ]),
      references: Object.freeze([r("entityId", Object.freeze(["entity"]))]),
      fixture: {
        entityId: "entity",
        name: "name",
        dataType: "string",
        primaryKey: true,
        foreignKey: false,
      },
    }),
    ot("key-constraint", {
      fields: Object.freeze([
        s("entityId"),
        sl("attributeIds", { minItems: 1 }),
      ]),
      references: Object.freeze([
        r("entityId", Object.freeze(["entity"])),
        r("attributeIds", Object.freeze(["attribute"]), { many: true }),
      ]),
      fixture: {
        entityId: "entity",
        attributeIds: Object.freeze(["attribute"]),
      },
    }),
  ]),
});
