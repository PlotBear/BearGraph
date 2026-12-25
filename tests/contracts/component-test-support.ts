import {
  validateComponentDataValue,
  type ComponentDefinition,
  type SchemaContext,
} from "../../src/core/components/types.js";
import type { JsonObject } from "../../src/index.js";

export const pieDefinitionV1: ComponentDefinition<JsonObject> = Object.freeze({
  kind: "mermaid.pie",
  version: 1,
  semanticFamily: "pie",
  editModel: "D",
  allowedKinds: [{ kind: "pie", role: "semantic-root" }],
  libraryGroup: Object.freeze({ id: "advanced", label: "高级组件" }),
  dataSchema: Object.freeze({
    id: "mermaid.pie.data",
    version: 1,
    validate(value: unknown, context = {}) {
      return validateComponentDataValue<JsonObject>(
        value,
        context,
        (input, issue) => {
          if (!input || typeof input !== "object" || Array.isArray(input)) {
            issue("data", "OBJECT_REQUIRED", "Pie data must be an object.");
            return;
          }
          const record = input as Record<string, unknown>;
          const items = record.items;
          if (!Array.isArray(items)) {
            issue(
              "/items",
              "ITEMS_REQUIRED",
              "Pie data requires an items array.",
            );
            return;
          }
          const seen = new Set<string>();
          items.forEach((item, index) => {
            if (!item || typeof item !== "object" || Array.isArray(item)) {
              issue(
                `/items/${index}`,
                "ITEM_OBJECT_REQUIRED",
                "Pie item must be an object.",
              );
              return;
            }
            const row = item as Record<string, unknown>;
            if (typeof row.id !== "string" || row.id.length === 0) {
              issue(
                `/items/${index}/id`,
                "OBJECT_ID_REQUIRED",
                "Pie item requires a stable id.",
              );
            } else if (seen.has(row.id)) {
              issue(
                `/items/${index}/id`,
                "DUPLICATE_OBJECT_ID",
                "Pie item id must be unique.",
                { objectId: row.id },
              );
            } else seen.add(row.id);
            if (typeof row.label !== "string")
              issue(
                `/items/${index}/label`,
                "LABEL_REQUIRED",
                "Pie item requires a label.",
              );
            if (
              typeof row.value !== "number" ||
              !Number.isFinite(row.value) ||
              row.value < 0
            ) {
              issue(
                `/items/${index}/value`,
                "VALUE_INVALID",
                "Pie item value must be a finite non-negative number.",
              );
            }
          });
        },
      );
    },
    listObjects(value: JsonObject, context: SchemaContext = {}) {
      return ((value.items as readonly JsonObject[] | undefined) ?? []).map(
        (item) => ({
          componentId: context.componentId ?? "",
          objectId: String(item.id),
          objectType: "pie.item",
          role: "slice",
        }),
      );
    },
  }),
  slots: [],
  portRules: [],
  editor: Object.freeze({ id: "mermaid.pie.editor", kind: "object-list" }),
  layoutId: "mermaid.pie",
  commands: [],
  exportPolicy: Object.freeze({ preferred: "G", candidates: ["G", "S"] }),
}) as ComponentDefinition<JsonObject>;
