import { defineFamilySpec, ot, e, s, r } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "cynefin",
  label: "Cynefin",
  editModel: "C",
  libraryGroup: { id: "cynefin", label: "Cynefin" },
  objectTypes: Object.freeze([
    ot("domain", {
      fields: Object.freeze([
        e(
          "name",
          Object.freeze([
            "complex",
            "complicated",
            "clear",
            "chaotic",
            "confusion",
          ]),
        ),
      ]),
      fixture: { name: "complex" },
    }),
    ot("item", {
      fields: Object.freeze([s("label"), s("domainId")]),
      references: Object.freeze([r("domainId", Object.freeze(["domain"]))]),
      fixture: { label: "Investigate root cause", domainId: "domain" },
    }),
    ot("transition", {
      fields: Object.freeze([
        s("sourceId"),
        s("targetId"),
        s("label", { optional: true }),
      ]),
      references: Object.freeze([
        r("sourceId", Object.freeze(["domain", "item"])),
        r("targetId", Object.freeze(["domain", "item"])),
      ]),
      fixture: {
        sourceId: "domain",
        targetId: "domain",
        label: "Pattern identified",
      },
    }),
  ]),
});
