import {
  type GraphJsonV1,
  type ComponentV1,
  type JsonValue,
  type JsonObject,
  TREEVIEW_ICON_THEMES,
  type TreeViewIconTheme,
  TREE_LAYOUT_MODES,
  type TreeLayoutMode,
} from "./types.js";
import { type ComponentDefinitionRegistryLike } from "./hierarchy.js";
import { type ValidationIssue } from "./diagnostics.js";
import { editModelForFamily } from "../mermaid-families.js";
import {
  topLevelComponentKindsForFamily,
  topLevelConnectionKindsForFamily,
  hasSemanticObjects,
  validateSemanticDataObjectTypes,
} from "../graph-json-family-contract.js";
import { semanticKindRoleForFamily } from "../semantic-kind-roles.js";
import {
  isSemanticShapeForFamily,
  semanticShapesForFamilyKind,
} from "../semantic-identity.js";
import { validateRegisteredComponentData } from "./component-data-validation.js";

function issue(
  code: string,
  message: string,
  jsonPointer: string,
  componentId?: string,
  connectionId?: string,
): ValidationIssue {
  return {
    code,
    severity: "error",
    message,
    jsonPointer,
    ...(componentId === undefined ? {} : { componentId }),
    ...(connectionId === undefined ? {} : { connectionId }),
  };
}

function jsonRecord(value: JsonValue | undefined): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateTreeLayout(
  component: ComponentV1,
  pointer: string,
): ValidationIssue[] {
  const tree = component.layout.tree;
  if (tree === undefined) return [];
  const fail = (field: string, message: string) =>
    issue(
      "TREE_LAYOUT_INVALID",
      message,
      `${pointer}/layout/tree${field}`,
      component.id,
    );
  if (
    component.semanticFamily !== "mindmap" &&
    component.semanticFamily !== "treeview"
  ) {
    return [fail("", "Tree layout is supported only by mindmap and treeview.")];
  }
  if (!jsonRecord(tree)) return [fail("", "Tree layout must be an object.")];
  const issues: ValidationIssue[] = [];
  const fields =
    component.semanticFamily === "treeview"
      ? ["mode", "sides", "dropCap", "indent", "align", "iconTheme"]
      : ["mode", "sides"];
  for (const key of Object.keys(tree))
    if (!fields.includes(key)) {
      issues.push(fail(`/${key}`, "Unknown tree layout field: " + key));
    }
  if (tree.dropCap !== undefined && typeof tree.dropCap !== "boolean")
    issues.push(fail("/dropCap", "dropCap must be a boolean."));
  if (
    tree.indent !== undefined &&
    (typeof tree.indent !== "number" ||
      !Number.isFinite(tree.indent) ||
      tree.indent < 0)
  ) {
    issues.push(
      fail("/indent", "Indent must be a finite non-negative number."),
    );
  }
  if (
    tree.align !== undefined &&
    tree.align !== "start" &&
    tree.align !== "center"
  )
    issues.push(fail("/align", "Align must be start or center."));
  if (
    tree.iconTheme !== undefined &&
    !TREEVIEW_ICON_THEMES.includes(tree.iconTheme as TreeViewIconTheme)
  ) {
    issues.push(fail("/iconTheme", "Invalid TreeView icon theme."));
  }
  if (
    !TREE_LAYOUT_MODES.includes(tree.mode as TreeLayoutMode) ||
    (tree.mode === "inline" && component.semanticFamily !== "treeview")
  ) {
    issues.push(fail("/mode", "Invalid tree layout mode for this family."));
  }
  if (tree.sides !== undefined) {
    if (!jsonRecord(tree.sides))
      issues.push(fail("/sides", "Tree branch sides must be an object."));
    else
      for (const [id, side] of Object.entries(tree.sides)) {
        if (id.trim() === "" || (side !== "left" && side !== "right")) {
          issues.push(
            fail(
              "/sides/" + id.replace(/~/g, "~0").replace(/\//g, "~1"),
              "Tree branch side must be left or right with a stable object ID.",
            ),
          );
        }
      }
  }
  return issues;
}

/**
 * metadata.diagramType selects a closed kind/semanticKind contract. N accepts
 * only insertable nodes and registered connectors; C/D owns one exact root.
 * Structured object types are protocol-scoped, and the production dataSchema
 * additionally validates fields and references. A registry cannot widen kinds.
 */
export function validateFamilyContract(
  value: GraphJsonV1,
  registry?: ComponentDefinitionRegistryLike,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const diagramType = value.metadata.diagramType;
  const editModel = editModelForFamily(diagramType);
  const structured = editModel !== "N";
  const componentKinds = topLevelComponentKindsForFamily(diagramType);
  const connectionKinds = topLevelConnectionKindsForFamily(diagramType);

  for (const [index, input] of (value.metadata.inputs ?? []).entries()) {
    if (input.family !== undefined && input.family !== diagramType) {
      issues.push(
        issue(
          "FAMILY_MISMATCH",
          'Input family "' +
            input.family +
            '" does not match document diagramType "' +
            diagramType +
            '".',
          "/metadata/inputs/" + index + "/family",
        ),
      );
    }
  }

  value.components.forEach((component, index) => {
    const pointer = "/components/" + index;
    issues.push(...validateTreeLayout(component, pointer));
    if (component.semanticFamily !== diagramType) {
      issues.push(
        issue(
          "COMPONENT_SEMANTIC_FAMILY_MISMATCH",
          'Component "' +
            component.id +
            '" semanticFamily "' +
            component.semanticFamily +
            '" does not match document diagramType "' +
            diagramType +
            '".',
          pointer + "/semanticFamily",
          component.id,
        ),
      );
    }
    const role = semanticKindRoleForFamily(diagramType, component.semanticKind);
    if (role === undefined) {
      issues.push(
        issue(
          "COMPONENT_SEMANTIC_KIND_INVALID",
          'Component semanticKind "' +
            component.semanticKind +
            '" is not registered for family "' +
            diagramType +
            '".',
          pointer + "/semanticKind",
          component.id,
        ),
      );
    } else if (role !== (structured ? "semantic-root" : "insertable-shape")) {
      issues.push(
        issue(
          role === "connector"
            ? "COMPONENT_SEMANTIC_KIND_CONNECTOR_FORBIDDEN"
            : "COMPONENT_SEMANTIC_KIND_FORBIDDEN",
          'Semantic role "' +
            role +
            '" cannot be placed as a top-level ' +
            diagramType +
            " component.",
          pointer + "/semanticKind",
          component.id,
        ),
      );
    }
    if (!Object.prototype.hasOwnProperty.call(componentKinds, component.kind)) {
      issues.push(
        issue(
          "COMPONENT_KIND_INVALID",
          'Component kind "' +
            component.kind +
            '" is not a registered top-level kind for "' +
            diagramType +
            '".',
          pointer + "/kind",
          component.id,
        ),
      );
    } else if (componentKinds[component.kind] !== component.semanticKind) {
      issues.push(
        issue(
          "COMPONENT_SEMANTIC_KIND_MISMATCH",
          'Component kind "' +
            component.kind +
            '" requires semanticKind "' +
            componentKinds[component.kind] +
            '".',
          pointer + "/semanticKind",
          component.id,
        ),
      );
    }
    if (structured || hasSemanticObjects(component.data)) {
      issues.push(
        ...validateSemanticDataObjectTypes(
          diagramType,
          component.data,
          pointer + "/data",
          component.id,
        ),
      );
    }
    if (
      !structured &&
      Object.prototype.hasOwnProperty.call(component.data, "shape")
    ) {
      const shape = component.data.shape;
      if (
        typeof shape !== "string" ||
        !isSemanticShapeForFamily(diagramType, shape)
      ) {
        issues.push(
          issue(
            "COMPONENT_SHAPE_INVALID",
            'Visual shape "' +
              String(shape) +
              '" is not registered for family "' +
              diagramType +
              '".',
            pointer + "/data/shape",
            component.id,
          ),
        );
      } else if (
        !semanticShapesForFamilyKind(
          diagramType,
          component.semanticKind,
        ).includes(shape)
      ) {
        issues.push(
          issue(
            "COMPONENT_SHAPE_SEMANTIC_KIND_MISMATCH",
            'Visual shape "' +
              shape +
              '" does not map to semanticKind "' +
              component.semanticKind +
              '" in family "' +
              diagramType +
              '".',
            pointer + "/data/shape",
            component.id,
          ),
        );
      }
    }
    // N visual components carry their direct fields on the component. Only the
    // reserved structured-object branch is a production dataSchema boundary.
    // C/D roots always require a resolved production schema, including when no
    // registry is supplied, so missing capability never degrades into success.
    const emptyVisualNData =
      !structured &&
      component.data !== null &&
      typeof component.data === "object" &&
      !Array.isArray(component.data) &&
      Object.keys(component.data).length === 0;
    issues.push(
      ...validateRegisteredComponentData(
        diagramType,
        component,
        pointer + "/data",
        registry,
        structured,
        false,
        emptyVisualNData,
      ),
    );
    if (structured) {
      if (component.placement.parentId !== null) {
        issues.push(
          issue(
            "FAMILY_ROOT_REQUIRED",
            diagramType + " semantic components must be document roots.",
            pointer + "/placement/parentId",
            component.id,
          ),
        );
      }
      if (component.ports.length > 0) {
        issues.push(
          issue(
            "FAMILY_PORT_FORBIDDEN",
            "Semantic root for " +
              diagramType +
              " must not expose top-level ports or anchors.",
            pointer + "/ports",
            component.id,
          ),
        );
      }
    }
  });

  value.connections.forEach((connection, index) => {
    const pointer = "/connections/" + index;
    if (connection.semanticFamily !== diagramType) {
      issues.push(
        issue(
          "FAMILY_MISMATCH",
          'Connection "' +
            connection.id +
            '" belongs to "' +
            connection.semanticFamily +
            '", not document diagramType "' +
            diagramType +
            '".',
          pointer + "/semanticFamily",
          undefined,
          connection.id,
        ),
      );
    }
    if (
      semanticKindRoleForFamily(diagramType, connection.semanticKind) !==
      "connector"
    ) {
      issues.push(
        issue(
          "CONNECTION_SEMANTIC_KIND_INVALID",
          'Connection semanticKind "' +
            connection.semanticKind +
            '" is not a registered connector for family "' +
            diagramType +
            '".',
          pointer + "/semanticKind",
          undefined,
          connection.id,
        ),
      );
    }
    if (
      !Object.prototype.hasOwnProperty.call(connectionKinds, connection.kind)
    ) {
      issues.push(
        issue(
          "CONNECTION_KIND_INVALID",
          'Connection kind "' +
            connection.kind +
            '" is not registered for family "' +
            diagramType +
            '".',
          pointer + "/kind",
          undefined,
          connection.id,
        ),
      );
    } else if (
      !connectionKinds[connection.kind]!.includes(connection.semanticKind)
    ) {
      issues.push(
        issue(
          "CONNECTION_SEMANTIC_KIND_INVALID",
          'Connection kind "' +
            connection.kind +
            '" cannot claim semanticKind "' +
            connection.semanticKind +
            '".',
          pointer + "/semanticKind",
          undefined,
          connection.id,
        ),
      );
    }
  });

  if (structured) {
    if (value.components.length !== 1) {
      issues.push(
        issue(
          "FAMILY_COMPONENT_COUNT",
          diagramType + " must contain exactly one semantic root component.",
          "/components",
        ),
      );
    }
    if (value.connections.length > 0) {
      issues.push(
        issue(
          "FAMILY_CONNECTION_FORBIDDEN",
          diagramType +
            " internal relationships belong to semantic data, not top-level connections.",
          "/connections",
        ),
      );
    }
  }
  return issues;
}
