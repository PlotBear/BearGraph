import { defineFamilySpec, ot, s } from "./schema-helpers.js";

// RequirementDB initializes optional body values to ''. A named declaration
// with no body must not acquire invented text/type merely to satisfy a schema.
const bodyString = (name: string) =>
  s(name, { optional: true, allowEmpty: true });

export const familySpec = defineFamilySpec({
  family: "requirement",
  label: "Requirement",
  editModel: "N",
  libraryGroup: { id: "requirement", label: "需求图" },
  objectTypes: Object.freeze([
    ot("requirement", {
      fields: Object.freeze([
        s("label"),
        bodyString("text"),
        bodyString("requirementId"),
        s("requirementType", { optional: true }),
        bodyString("risk"),
        bodyString("verifyMethod"),
      ]),
      fixture: {
        label: "R1",
        text: "System requirement",
        requirementId: "REQ-1",
        requirementType: "functional",
        risk: "medium",
        verifyMethod: "test",
      },
    }),
    ot("element", {
      fields: Object.freeze([
        s("label"),
        bodyString("elementType"),
        bodyString("docRef"),
      ]),
      fixture: { label: "Checkout", elementType: "element", docRef: "REQ-1" },
    }),
    ot("functional-requirement", {
      fields: Object.freeze([
        s("label"),
        bodyString("text"),
        bodyString("requirementId"),
        s("requirementType", { optional: true }),
        bodyString("risk"),
        bodyString("verifyMethod"),
      ]),
      fixture: {
        label: "FR-1",
        text: "Respond",
        requirementId: "FR-1",
        requirementType: "functional",
        risk: "low",
        verifyMethod: "test",
      },
    }),
    ot("performance-requirement", {
      fields: Object.freeze([
        s("label"),
        bodyString("text"),
        bodyString("requirementId"),
        s("requirementType", { optional: true }),
        bodyString("risk"),
        bodyString("verifyMethod"),
      ]),
      fixture: {
        label: "PR-1",
        text: "Latency",
        requirementId: "PR-1",
        requirementType: "performance",
        risk: "high",
        verifyMethod: "benchmark",
      },
    }),
    ...(
      [
        ["interface-requirement", "interfaceRequirement", "Interface contract"],
        ["physical-requirement", "physicalRequirement", "Physical constraints"],
        ["design-constraint", "designConstraint", "Design constraint"],
      ] as const
    ).map(([kind, requirementType, text]) =>
      ot(kind, {
        fields: Object.freeze([
          s("label"),
          bodyString("text"),
          bodyString("requirementId"),
          s("requirementType", { optional: true }),
          bodyString("risk"),
          bodyString("verifyMethod"),
        ]),
        fixture: {
          label: text,
          text,
          requirementType,
          risk: "medium",
          verifyMethod: "test",
        },
      }),
    ),
  ]),
});
