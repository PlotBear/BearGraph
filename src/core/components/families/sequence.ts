import { defineFamilySpec, ot, s, e, b, r, n, sl } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "sequence",
  label: "Sequence",
  editModel: "C",
  libraryGroup: { id: "sequence", label: "时序图" },
  objectTypes: Object.freeze([
    ot("participant", {
      fields: Object.freeze([
        s("label"),
        e(
          "participantKind",
          Object.freeze([
            "participant",
            "boundary",
            "control",
            "entity",
            "database",
            "collections",
            "queue",
          ]),
        ),
        b("wrap", { optional: true }),
        s("createMessageId", { optional: true }),
        s("destroyMessageId", { optional: true }),
      ]),
      references: Object.freeze([
        r("createMessageId", Object.freeze(["message"])),
        r("destroyMessageId", Object.freeze(["message"])),
      ]),
      fixture: { label: "Web app", participantKind: "participant" },
    }),
    ot("actor", {
      fields: Object.freeze([
        s("label"),
        b("wrap", { optional: true }),
        s("createMessageId", { optional: true }),
        s("destroyMessageId", { optional: true }),
      ]),
      references: Object.freeze([
        r("createMessageId", Object.freeze(["message"])),
        r("destroyMessageId", Object.freeze(["message"])),
      ]),
      fixture: { label: "Customer" },
    }),
    ot("message", {
      fields: Object.freeze([
        s("fromId"),
        s("toId"),
        s("text", { allowEmpty: true }),
        b("wrap", { optional: true }),
        e("lineStyle", Object.freeze(["solid", "dashed", "dotted"])),
        e(
          "arrow",
          Object.freeze([
            "filled",
            "open",
            "cross",
            "point",
            "bidirectional",
            "filled-top",
            "filled-bottom",
            "stick-top",
            "stick-bottom",
            "filled-top-reverse",
            "filled-bottom-reverse",
            "stick-top-reverse",
            "stick-bottom-reverse",
          ]),
        ),
        e(
          "centralConnection",
          Object.freeze(["none", "source", "target", "both"]),
          { optional: true },
        ),
        s("fragmentId", { optional: true }),
        // Legacy editor-only metadata; real branch boundaries are ordered
        // fragment-section events, including empty/non-message sections.
        s("branchId", {
          optional: true,
          editorOnly: true,
          reset: { category: "structure", policy: "preserve" },
        }),
      ]),
      references: Object.freeze([
        r("fromId", Object.freeze(["participant", "actor"])),
        r("toId", Object.freeze(["participant", "actor"])),
        r("fragmentId", Object.freeze(["loop", "alt"])),
      ]),
      fixture: {
        fromId: "participant",
        toId: "actor",
        text: "Place order",
        lineStyle: "solid",
        arrow: "filled",
      },
    }),
    // Official nonvisual parser control; deliberately absent from the visual palette.
    ot("autonumber", {
      fields: Object.freeze([
        b("visible"),
        n("start", { optional: true, min: 0 }),
        n("step", { optional: true, min: 0 }),
        s("fragmentId", { optional: true }),
      ]),
      references: Object.freeze([
        r("fragmentId", Object.freeze(["loop", "alt"])),
      ]),
      fixture: { visible: false },
    }),
    // Official else/and/option control, not a separately insertable shape.
    ot("fragment-section", {
      fields: Object.freeze([
        s("label", { allowEmpty: true }),
        s("fragmentId"),
      ]),
      references: Object.freeze([
        r("fragmentId", Object.freeze(["loop", "alt"])),
      ]),
      fixture: { label: "Rejected", fragmentId: "alt" },
    }),
    ot("activation", {
      fields: Object.freeze([
        s("participantId"),
        b("active"),
        s("messageId", { optional: true }),
        s("fragmentId", { optional: true }),
      ]),
      references: Object.freeze([
        r("participantId", Object.freeze(["participant", "actor"])),
        r("messageId", Object.freeze(["message"])),
        r("fragmentId", Object.freeze(["loop", "alt"])),
      ]),
      fixture: { participantId: "participant", active: true },
    }),
    ot("note", {
      fields: Object.freeze([
        s("text"),
        sl("participantIds", { minItems: 1 }),
        e("placement", Object.freeze(["left", "right", "over"]), {
          optional: true,
        }),
        s("fragmentId", { optional: true }),
      ]),
      references: Object.freeze([
        r("participantIds", Object.freeze(["participant", "actor"]), {
          many: true,
        }),
        r("fragmentId", Object.freeze(["loop", "alt"])),
      ]),
      fixture: {
        text: "Payment boundary",
        participantIds: Object.freeze(["participant", "actor"]),
      },
    }),
    ot("loop", {
      fields: Object.freeze([
        s("label", { allowEmpty: true }),
        e(
          "fragmentKind",
          Object.freeze(["loop", "par", "par_over", "break", "rect"]),
          { optional: true },
        ),
        sl("messageIds", { optional: true }),
        s("fragmentId", { optional: true }),
      ]),
      references: Object.freeze([
        r("messageIds", Object.freeze(["message"]), { many: true }),
        r("fragmentId", Object.freeze(["loop", "alt"])),
      ]),
      fixture: { label: "Retry" },
    }),
    ot("alt", {
      fields: Object.freeze([
        s("label", { allowEmpty: true }),
        sl("branches", { minItems: 1, allowEmpty: true }),
        e("fragmentKind", Object.freeze(["alt", "opt", "critical"]), {
          optional: true,
        }),
        sl("messageIds", { optional: true }),
        s("fragmentId", { optional: true }),
        // Legacy editor-only field; not the persisted section ordering.
        sl("branchIds", {
          optional: true,
          editorOnly: true,
          reset: { category: "structure", policy: "preserve" },
        }),
      ]),
      references: Object.freeze([
        r("messageIds", Object.freeze(["message"]), { many: true }),
        r("fragmentId", Object.freeze(["loop", "alt"])),
      ]),
      fixture: {
        label: "Approved",
        branches: Object.freeze(["Approved", "Rejected"]),
      },
    }),
  ]),
});
