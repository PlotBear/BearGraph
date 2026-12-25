import {
  type JsonObject,
  type GraphJsonV1,
  type ComponentV1,
} from "./types.js";
import { type ValidationIssue } from "./diagnostics.js";

/** Maximum persisted component nesting depth, measured with root depth = 0. */
export const HIERARCHY_MAX_DEPTH = 64;

export interface ComponentKindSelectorLike {
  readonly kind: string;
  readonly version?: number;
  readonly libraryRef?: string;
}

export interface SlotDefinitionLike {
  readonly id: string;
  readonly label?: string;
  readonly accepts: readonly ComponentKindSelectorLike[];
  readonly minChildren?: number;
  readonly maxChildren?: number;
}

export interface PortRuleLike {
  readonly id: string;
  readonly binding: "component" | "object";
  readonly objectType?: string;
  readonly role?: string;
  readonly direction: "in" | "out" | "bidirectional";
  readonly connectionKinds?: readonly string[];
}

export interface SemanticObjectRefLike {
  readonly componentId: string;
  readonly objectId: string;
  readonly objectType: string;
  readonly role: string;
}

export interface ComponentDataSchemaLike {
  readonly id: string;
  readonly version?: number;
  listObjects?(
    value: JsonObject,
    context?: { readonly componentId?: string },
  ): readonly SemanticObjectRefLike[];
}

export interface ComponentDefinitionLike {
  readonly kind: string;
  readonly version: number;
  readonly semanticFamily: string;
  readonly editModel: "N" | "C" | "D";
  readonly slots: readonly SlotDefinitionLike[];
  readonly portRules: readonly PortRuleLike[];
  readonly dataSchema: ComponentDataSchemaLike;
}

export interface ComponentLookupLike {
  readonly libraryRef: string;
  readonly kind: string;
  readonly version: number;
}

/** Structural interface implemented by diagram-components without a domain dependency on that package. */
export interface ComponentDefinitionRegistryLike {
  resolve(lookup: ComponentLookupLike): ComponentDefinitionLike | undefined;
}

function issue(
  code: string,
  message: string,
  jsonPointer: string,
  componentId?: string,
): ValidationIssue {
  return {
    code,
    severity: "error",
    message,
    jsonPointer,
    ...(componentId === undefined ? {} : { componentId }),
  };
}

function componentPointer(index: number, suffix = ""): string {
  return `/components/${index}${suffix}`;
}

function resolveDefinition(
  component: ComponentV1,
  registry: ComponentDefinitionRegistryLike,
): ComponentDefinitionLike | undefined {
  return registry.resolve({
    libraryRef: component.libraryRef,
    kind: component.kind,
    version: component.version,
  });
}

function selectorMatches(
  selector: ComponentKindSelectorLike,
  child: ComponentV1,
): boolean {
  return (
    selector.kind.length > 0 &&
    selector.kind === child.kind &&
    (selector.version === undefined || selector.version === child.version) &&
    (selector.libraryRef === undefined ||
      selector.libraryRef === child.libraryRef)
  );
}

function validOrder(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

function reportCycles(
  components: readonly ComponentV1[],
  index: ReadonlyMap<string, number>,
  issues: ValidationIssue[],
): void {
  const state = new Map<string, 0 | 1 | 2>();
  const reportedCycles = new Set<string>();
  const visit = (rootId: string, id: string): void => {
    state.set(id, 1);
    const component = components[index.get(id) ?? -1];
    const parentId = component?.placement.parentId;
    if (parentId !== null && parentId !== undefined && index.has(parentId)) {
      if (parentId === id || state.get(parentId) === 1) {
        if (!reportedCycles.has(rootId)) {
          reportedCycles.add(rootId);
          issues.push(
            issue(
              "PLACEMENT_CYCLE",
              'Component placement hierarchy contains a cycle at "' + id + '".',
              componentPointer(index.get(id) ?? 0, "/placement/parentId"),
              id,
            ),
          );
        }
      } else if ((state.get(parentId) ?? 0) === 0) {
        visit(rootId, parentId);
      }
    }
    state.set(id, 2);
  };
  for (const component of components) {
    if ((state.get(component.id) ?? 0) === 0) {
      visit(component.id, component.id);
      for (const [id, value] of state) if (value === 1) state.set(id, 2);
    }
  }
}

function reportDepth(
  components: readonly ComponentV1[],
  index: ReadonlyMap<string, number>,
  issues: ValidationIssue[],
): void {
  let exceeded = false;
  for (const component of components) {
    let current: ComponentV1 | undefined = component;
    let depth = 0;
    const seen = new Set<string>();
    while (current && current.placement.parentId !== null) {
      if (seen.has(current.id)) break;
      seen.add(current.id);
      const parent: ComponentV1 | undefined =
        components[index.get(current.placement.parentId) ?? -1];
      if (!parent) break;
      depth++;
      if (depth > HIERARCHY_MAX_DEPTH) {
        if (!exceeded) {
          exceeded = true;
          const position = index.get(component.id) ?? 0;
          issues.push(
            issue(
              "HIERARCHY_DEPTH_EXCEEDED",
              "Component placement depth exceeds " + HIERARCHY_MAX_DEPTH + ".",
              componentPointer(position),
              component.id,
            ),
          );
        }
        break;
      }
      current = parent;
    }
  }
}

export function validateComponentHierarchy(
  doc: GraphJsonV1,
  registry: ComponentDefinitionRegistryLike,
): readonly ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const index = new Map<string, number>();
  for (const [position, component] of doc.components.entries()) {
    if (!index.has(component.id)) index.set(component.id, position);
  }
  const definitions = new Map<string, ComponentDefinitionLike>();
  for (const [position, component] of doc.components.entries()) {
    const definition = resolveDefinition(component, registry);
    if (!definition) {
      issues.push(
        issue(
          "COMPONENT_DEFINITION_NOT_FOUND",
          'No component definition matches "' +
            component.libraryRef +
            "+" +
            component.kind +
            "@" +
            component.version +
            '".',
          componentPointer(position, "/kind"),
          component.id,
        ),
      );
    } else definitions.set(component.id, definition);
  }

  for (const [position, component] of doc.components.entries()) {
    if (component.placement.parentId === null) {
      if (component.placement.slotId !== undefined) {
        issues.push(
          issue(
            "ROOT_SLOT_NOT_ALLOWED",
            'Root component "' + component.id + '" must not declare a slotId.',
            componentPointer(position, "/placement/slotId"),
            component.id,
          ),
        );
      }
      continue;
    }
    const parentPosition = index.get(component.placement.parentId);
    if (parentPosition === undefined) {
      issues.push(
        issue(
          "UNKNOWN_PARENT",
          'Parent component "' +
            component.placement.parentId +
            '" does not exist.',
          componentPointer(position, "/placement/parentId"),
          component.id,
        ),
      );
      continue;
    }
    const parent = doc.components[parentPosition];
    const parentDefinition =
      definitions.get(parent.id) ?? resolveDefinition(parent, registry);
    if (!parentDefinition) continue;
    if (component.placement.slotId === undefined) {
      issues.push(
        issue(
          "SLOT_REQUIRED",
          'Child component "' +
            component.id +
            '" must declare the slot that contains it.',
          componentPointer(position, "/placement/slotId"),
          component.id,
        ),
      );
      continue;
    }
    const slot = parentDefinition.slots.find(
      (candidate) => candidate.id === component.placement.slotId,
    );
    if (!slot) {
      issues.push(
        issue(
          "UNKNOWN_SLOT",
          'Slot "' +
            component.placement.slotId +
            '" is not declared by parent "' +
            parent.id +
            '".',
          componentPointer(position, "/placement/slotId"),
          component.id,
        ),
      );
      continue;
    }
    if (
      !slot.accepts.some((selector) => selectorMatches(selector, component))
    ) {
      issues.push(
        issue(
          "SLOT_KIND_NOT_ALLOWED",
          'Component kind "' +
            component.kind +
            '" is not accepted by slot "' +
            slot.id +
            '" on parent "' +
            parent.id +
            '".',
          componentPointer(position, "/kind"),
          component.id,
        ),
      );
    }
  }

  const slotGroups = new Map<string, number[]>();
  for (const [position, component] of doc.components.entries()) {
    if (!validOrder(component.placement.order)) {
      issues.push(
        issue(
          "ORDER_INVALID",
          'Component "' +
            component.id +
            '" placement.order must be a non-negative integer.',
          componentPointer(position, "/placement/order"),
          component.id,
        ),
      );
    }
    const parentId = component.placement.parentId;
    const slotId = component.placement.slotId;
    if (parentId === null || slotId === undefined) continue;
    const parent = doc.components[index.get(parentId) ?? -1];
    if (!parent) continue;
    const parentDefinition =
      definitions.get(parent.id) ?? resolveDefinition(parent, registry);
    if (!parentDefinition?.slots.some((slot) => slot.id === slotId)) continue;
    const key = parentId + "\u0000" + slotId;
    const group = slotGroups.get(key) ?? [];
    group.push(position);
    slotGroups.set(key, group);
  }

  for (const [key, positions] of slotGroups) {
    const separator = key.indexOf("\u0000");
    const parentId = key.slice(0, separator);
    const slotId = key.slice(separator + 1);
    const orders = new Set<number>();
    for (const position of positions) {
      const component = doc.components[position];
      const order = component.placement.order;
      if (!validOrder(order)) continue;
      if (orders.has(order)) {
        issues.push(
          issue(
            "DUPLICATE_SLOT_ORDER",
            "Sibling order " +
              order +
              ' is duplicated in slot "' +
              slotId +
              '" of parent "' +
              parentId +
              '".',
            componentPointer(position, "/placement/order"),
            component.id,
          ),
        );
      } else orders.add(order);
    }
    const parent = doc.components[index.get(parentId) ?? -1];
    const parentDefinition = parent
      ? (definitions.get(parent.id) ?? resolveDefinition(parent, registry))
      : undefined;
    const slot = parentDefinition?.slots.find((item) => item.id === slotId);
    if (!slot) continue;
    if (slot.minChildren !== undefined && positions.length < slot.minChildren) {
      issues.push(
        issue(
          "SLOT_MIN_CHILDREN",
          'Slot "' +
            slotId +
            '" requires at least ' +
            slot.minChildren +
            " children.",
          componentPointer(index.get(parentId) ?? 0),
          parentId,
        ),
      );
    }
    if (slot.maxChildren !== undefined && positions.length > slot.maxChildren) {
      issues.push(
        issue(
          "SLOT_MAX_CHILDREN",
          'Slot "' +
            slotId +
            '" allows at most ' +
            slot.maxChildren +
            " children.",
          componentPointer(index.get(parentId) ?? 0),
          parentId,
        ),
      );
    }
  }

  reportCycles(doc.components, index, issues);
  reportDepth(doc.components, index, issues);
  return Object.freeze(issues);
}
