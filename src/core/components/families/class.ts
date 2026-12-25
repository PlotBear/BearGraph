import { defineFamilySpec, ot, s, b, e, r } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "class",
  label: "Class",
  editModel: "N",
  libraryGroup: { id: "class", label: "类图" },
  objectTypes: Object.freeze([
    ot("namespace", {
      fields: Object.freeze([s("label"), s("namespaceId", { optional: true })]),
      fixture: { label: "Store" },
    }),
    ot("class", {
      fields: Object.freeze([
        s("label"),
        b("abstract"),
        s("genericType", { optional: true }),
      ]),
      fixture: { label: "Animal", abstract: false },
    }),
    ot("interface", {
      fields: Object.freeze([s("label")]),
      fixture: { label: "Interface" },
    }),
    ot("attribute", {
      fields: Object.freeze([
        s("classId"),
        s("name"),
        s("dataType", { allowEmpty: true }),
        e(
          "visibility",
          Object.freeze(["public", "protected", "private", "package"]),
          { optional: true },
        ),
        b("abstract", { optional: true }),
        b("static", { optional: true }),
      ]),
      references: Object.freeze([r("classId", Object.freeze(["class"]))]),
      fixture: {
        classId: "class",
        name: "age",
        dataType: "int",
        visibility: "private",
      },
    }),
    ot("method", {
      fields: Object.freeze([
        s("classId"),
        s("name"),
        s("returnType", { allowEmpty: true }),
        e(
          "visibility",
          Object.freeze(["public", "protected", "private", "package"]),
          { optional: true },
        ),
        b("abstract"),
        b("static", { optional: true }),
      ]),
      references: Object.freeze([r("classId", Object.freeze(["class"]))]),
      fixture: {
        classId: "class",
        name: "isMammal",
        returnType: "boolean",
        visibility: "public",
        abstract: false,
      },
    }),
    ot("abstract-stereotype", {
      fields: Object.freeze([s("classId"), s("text")]),
      references: Object.freeze([r("classId", Object.freeze(["class"]))]),
      fixture: { classId: "class", text: "abstract" },
    }),
    ot("note", {
      fields: Object.freeze([s("classId", { optional: true }), s("text")]),
      references: Object.freeze([r("classId", Object.freeze(["class"]))]),
      fixture: { classId: "class", text: "Implemented with SVG" },
    }),
  ]),
});
