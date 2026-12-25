import { sl, e, ot, s } from "./schema-helpers.js";

export const stateAuthorStyleFields = Object.freeze([
  sl("classNames", { optional: true, allowEmpty: true }),
  sl("inlineStyles", { optional: true, allowEmpty: true }),
]);

/** Staged State additions. Register together with the kind/shape/slot tables. */
export const stateDescriptionFields = Object.freeze([
  sl("description", { optional: true, allowEmpty: true }),
]);

export const stateDirectionFields = Object.freeze([
  e("direction", ["TB", "BT", "LR", "RL"], { optional: true }),
]);

export const stateAdditionalObjectTypes = Object.freeze([
  ot("parallel-region", {
    fields: [...stateDirectionFields, ...stateAuthorStyleFields],
    fixture: { direction: "TB" },
  }),
  ot("fork", {
    fields: [s("label", { allowEmpty: true }), ...stateAuthorStyleFields],
    fixture: { label: "Fork" },
  }),
  ot("join", {
    fields: [s("label", { allowEmpty: true }), ...stateAuthorStyleFields],
    fixture: { label: "Join" },
  }),
  ot("note", {
    fields: [
      s("label", { allowEmpty: true }),
      s("targetId"),
      e("position", ["left of", "right of"]),
      ...stateAuthorStyleFields,
    ],
    fixture: { label: "A note", targetId: "state-owner", position: "right of" },
  }),
]);
