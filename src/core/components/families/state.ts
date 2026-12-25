import { defineFamilySpec, ot, s, b, e } from "./schema-helpers.js";
import {
  stateDescriptionFields,
  stateAuthorStyleFields,
  stateDirectionFields,
  stateAdditionalObjectTypes,
} from "./state-semantic-spec.js";

export const familySpec = defineFamilySpec({
  family: "state",
  label: "State",
  editModel: "N",
  libraryGroup: { id: "state", label: "状态图" },
  objectTypes: Object.freeze([
    ot("state", {
      fields: Object.freeze([
        s("label"),
        b("initial"),
        b("final"),
        ...stateDescriptionFields,
        ...stateAuthorStyleFields,
      ]),
      fixture: { label: "Still", initial: true, final: false },
    }),
    ot("composite-state", {
      fields: Object.freeze([
        s("label"),
        ...stateDirectionFields,
        ...stateAuthorStyleFields,
      ]),
      fixture: { label: "Order lifecycle" },
    }),
    ot("choice", {
      fields: Object.freeze([s("label"), ...stateAuthorStyleFields]),
      fixture: { label: "Choice" },
    }),
    ot("terminator", {
      fields: Object.freeze([
        e("kind", Object.freeze(["start", "end"])),
        ...stateAuthorStyleFields,
      ]),
      fixture: { kind: "start" },
    }),
    ...stateAdditionalObjectTypes,
  ]),
});
