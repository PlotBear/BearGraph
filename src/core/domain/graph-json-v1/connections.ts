import {
  type GraphJsonV1,
  type ComponentV1,
  type PortV1,
  type PortBindingV1,
  type ConnectionV1,
  type ConnectionEndpointV1,
} from "./types.js";
import {
  type ComponentDefinitionRegistryLike,
  type ComponentDefinitionLike,
} from "./hierarchy.js";
import { type ValidationIssue } from "./diagnostics.js";

const CONNECTION_OWNER_MISMATCH = "CONNECTION_OWNER_MISMATCH" as const;

function issue(
  code: string,
  message: string,
  jsonPointer: string,
  extra: Pick<
    ValidationIssue,
    "componentId" | "objectId" | "connectionId"
  > = {},
): ValidationIssue {
  return { code, severity: "error", message, jsonPointer, ...extra };
}

function definitionFor(
  component: ComponentV1,
  registry: ComponentDefinitionRegistryLike,
): ComponentDefinitionLike | undefined {
  return registry.resolve({
    libraryRef: component.libraryRef,
    kind: component.kind,
    version: component.version,
  });
}

function componentMap(
  doc: Pick<GraphJsonV1, "components">,
): ReadonlyMap<string, ComponentV1> {
  const components = new Map<string, ComponentV1>();
  for (const component of doc.components) {
    if (!components.has(component.id)) components.set(component.id, component);
  }
  return components;
}

/**
 * Returns the nearest component identity shared by both ancestor chains, or null.
 * Ancestor chains include the endpoint component itself.
 */
export function nearestCommonAncestor(
  doc: Pick<GraphJsonV1, "components">,
  sourceId: string,
  targetId: string,
): string | null {
  const components = componentMap(doc);
  const sourceAncestors = new Set<string>();
  const seenSource = new Set<string>();
  let source = components.get(sourceId);
  while (source && !seenSource.has(source.id)) {
    seenSource.add(source.id);
    sourceAncestors.add(source.id);
    source =
      source.placement.parentId === null
        ? undefined
        : components.get(source.placement.parentId);
  }

  const seenTarget = new Set<string>();
  let target = components.get(targetId);
  while (target && !seenTarget.has(target.id)) {
    seenTarget.add(target.id);
    if (sourceAncestors.has(target.id)) return target.id;
    target =
      target.placement.parentId === null
        ? undefined
        : components.get(target.placement.parentId);
  }
  return null;
}

export type ConnectionOwnerContext = Pick<
  ConnectionV1,
  "kind" | "semanticFamily" | "semanticKind" | "source" | "target"
>;

type ConnectionOwnerDocument = Pick<GraphJsonV1, "metadata" | "components">;

/** Semantic permission only; exact endpoint, port and registry checks still apply. */
export function isSupportedSelfConnection(
  doc: ConnectionOwnerDocument,
  connection: ConnectionOwnerContext,
): boolean {
  if (connection.source.componentId !== connection.target.componentId)
    return false;
  const component = doc.components.find(
    (candidate) => candidate.id === connection.source.componentId,
  );
  if (
    !component ||
    component.semanticFamily !== connection.semanticFamily ||
    doc.metadata.diagramType !== connection.semanticFamily
  )
    return false;
  if (connection.semanticFamily === "flowchart")
    return (
      connection.kind === "connection.flow" &&
      connection.semanticKind === "edge" &&
      ["node", "subgraph"].some(
        (kind) =>
          component.kind === `flowchart.${kind}` &&
          component.semanticKind === kind,
      )
    );
  if (connection.kind !== "connection.relation") return false;
  if (connection.semanticFamily === "class")
    return (
      component.kind === "class.class" &&
      component.semanticKind === "class" &&
      [
        "association",
        "dependency",
        "inheritance",
        "realization",
        "aggregation",
        "composition",
      ].includes(connection.semanticKind ?? "")
    );
  return (
    connection.semanticFamily === "state" &&
    connection.semanticKind === "transition" &&
    ["state", "composite-state", "choice", "fork", "join"].some(
      (kind) =>
        component.kind === `state.${kind}` && component.semanticKind === kind,
    )
  );
}

/** A legal self relation belongs beside its endpoint in the enclosing scope. */
export function connectionOwnerForEndpoints(
  doc: ConnectionOwnerDocument,
  connection: ConnectionOwnerContext,
): string | null {
  if (isSupportedSelfConnection(doc, connection))
    return doc.components.find(
      (component) => component.id === connection.source.componentId,
    )!.placement.parentId;
  return nearestCommonAncestor(
    doc,
    connection.source.componentId,
    connection.target.componentId,
  );
}

function validOffset(offset: unknown): boolean {
  return (
    typeof offset === "number" &&
    Number.isFinite(offset) &&
    offset >= 0 &&
    offset <= 1
  );
}

function checkPortBinding(
  component: ComponentV1,
  componentPosition: number,
  port: PortV1,
  portPosition: number,
  definition: ComponentDefinitionLike,
  issues: ValidationIssue[],
): void {
  const portPointer = `/components/${componentPosition}/ports/${portPosition}`;
  // Persisted v1 is a discriminated union, but validator input is runtime data.
  // Keep the binding and declared rule in locals so malformed object ports still
  // fail closed instead of relying on TypeScript-only guarantees.
  const binding: PortBindingV1 = port.bind;
  const declaredRuleId: string | undefined = port.ruleId;
  if (binding.scope === "component" && declaredRuleId !== undefined) {
    issues.push(
      issue(
        "PORT_RULE_ID_NOT_ALLOWED",
        `Component port "${port.id}" must not declare ruleId; its id is the exact rule id.`,
        `${portPointer}/ruleId`,
        { componentId: component.id },
      ),
    );
    return;
  }
  if (binding.scope === "object" && declaredRuleId === undefined) {
    issues.push(
      issue(
        "PORT_RULE_NOT_FOUND",
        `Object port "${port.id}" must declare its exact ruleId.`,
        `${portPointer}/ruleId`,
        {
          componentId: component.id,
          objectId: binding.objectId,
        },
      ),
    );
    return;
  }
  const ruleId = declaredRuleId ?? port.id;
  const rule = definition.portRules.find(
    (candidate) => candidate.id === ruleId,
  );
  if (!rule) {
    issues.push(
      issue(
        "PORT_RULE_NOT_FOUND",
        `Component definition "${definition.kind}@${definition.version}" has no exact rule "${ruleId}" for port "${port.id}".`,
        port.bind.scope === "object"
          ? `${portPointer}/ruleId`
          : `${portPointer}/id`,
        { componentId: component.id },
      ),
    );
    return;
  }
  if (rule.binding !== port.bind.scope) {
    issues.push(
      issue(
        "PORT_BINDING_MISMATCH",
        `Port "${port.id}" binding "${port.bind.scope}" does not match rule binding "${rule.binding}".`,
        `${portPointer}/bind/scope`,
        { componentId: component.id },
      ),
    );
    return;
  }
  if (port.bind.scope !== "object") return;
  const objectId = port.bind.objectId;
  if (typeof port.bind.role !== "string" || port.bind.role.length === 0) {
    issues.push(
      issue(
        "PORT_BINDING_MISMATCH",
        `Object port "${port.id}" must declare its bound role at runtime.`,
        `${portPointer}/bind/role`,
        { componentId: component.id, objectId },
      ),
    );
    return;
  }
  if (rule.objectType === undefined || rule.role === undefined) {
    issues.push(
      issue(
        "PORT_BINDING_MISMATCH",
        `Object port rule "${rule.id}" must declare objectType and role.`,
        `${portPointer}/bind`,
        { componentId: component.id, objectId },
      ),
    );
    return;
  }
  const objects =
    definition.dataSchema.listObjects?.(component.data, {
      componentId: component.id,
    }) ?? [];
  const object = objects.find((candidate) => candidate.objectId === objectId);
  if (!object) {
    issues.push(
      issue(
        "UNKNOWN_PORT_OBJECT",
        `Port "${port.id}" binds missing object "${port.bind.objectId}".`,
        `${portPointer}/bind/objectId`,
        { componentId: component.id, objectId },
      ),
    );
    return;
  }
  if (
    object.objectType !== rule.objectType ||
    object.role !== rule.role ||
    port.bind.role !== rule.role
  ) {
    issues.push(
      issue(
        "PORT_OBJECT_ROLE_MISMATCH",
        `Port "${port.id}" object type or role does not match its rule.`,
        `${portPointer}/bind`,
        { componentId: component.id, objectId },
      ),
    );
  }
}

function validatePorts(
  component: ComponentV1,
  componentPosition: number,
  definition: ComponentDefinitionLike,
  issues: ValidationIssue[],
): void {
  const pointer = `/components/${componentPosition}`;
  const portIds = new Set<string>();
  for (const [portPosition, port] of component.ports.entries()) {
    const portPointer = `${pointer}/ports/${portPosition}`;
    if (portIds.has(port.id)) {
      issues.push(
        issue(
          "DUPLICATE_PORT_ID",
          `Port id "${port.id}" is duplicated in component "${component.id}".`,
          `${portPointer}/id`,
          { componentId: component.id },
        ),
      );
    } else {
      portIds.add(port.id);
    }

    if (!validOffset(port.position.offset)) {
      issues.push(
        issue(
          "PORT_OFFSET_INVALID",
          `Port "${port.id}" offset must be a finite number in [0, 1].`,
          `${portPointer}/position/offset`,
          { componentId: component.id },
        ),
      );
    }

    checkPortBinding(
      component,
      componentPosition,
      port,
      portPosition,
      definition,
      issues,
    );
  }
}

function endpointRule(
  doc: GraphJsonV1,
  endpoint: ConnectionEndpointV1,
  registry: ComponentDefinitionRegistryLike,
  side: "source" | "target",
  connectionIndex: number,
  issues: ValidationIssue[],
):
  | {
      readonly component: ComponentV1;
      readonly port: PortV1;
      readonly direction: string;
      readonly connectionKinds?: readonly string[];
    }
  | undefined {
  const pointer = `/connections/${connectionIndex}/${side}`;
  const component = doc.components.find(
    (candidate) => candidate.id === endpoint.componentId,
  );
  if (!component) {
    issues.push(
      issue(
        "UNKNOWN_COMPONENT",
        `Endpoint component "${endpoint.componentId}" does not exist.`,
        `${pointer}/componentId`,
        {
          connectionId: doc.connections[connectionIndex]?.id,
          componentId: endpoint.componentId,
        },
      ),
    );
    return undefined;
  }
  const port = component.ports.find(
    (candidate) => candidate.id === endpoint.portId,
  );
  if (!port) {
    issues.push(
      issue(
        "UNKNOWN_PORT",
        `Endpoint port "${endpoint.portId}" does not exist on component "${component.id}".`,
        `${pointer}/portId`,
        {
          connectionId: doc.connections[connectionIndex]?.id,
          componentId: component.id,
        },
      ),
    );
    return undefined;
  }

  if (port.bind.scope === "object") {
    if (endpoint.objectId !== port.bind.objectId) {
      issues.push(
        issue(
          "ENDPOINT_OBJECT_MISMATCH",
          `Endpoint objectId must exactly match object-bound port "${port.id}".`,
          `${pointer}/objectId`,
          {
            connectionId: doc.connections[connectionIndex]?.id,
            componentId: component.id,
            objectId: endpoint.objectId ?? port.bind.objectId,
          },
        ),
      );
    }
  } else if (endpoint.objectId !== undefined) {
    issues.push(
      issue(
        "ENDPOINT_OBJECT_MISMATCH",
        `Component-bound port "${port.id}" cannot carry an endpoint objectId.`,
        `${pointer}/objectId`,
        {
          connectionId: doc.connections[connectionIndex]?.id,
          componentId: component.id,
          objectId: endpoint.objectId,
        },
      ),
    );
  }

  const definition = definitionFor(component, registry);
  const ruleId = port.bind.scope === "object" ? port.ruleId : port.id;
  const rule = definition?.portRules.find(
    (candidate) => candidate.id === ruleId,
  );
  if (!rule) return undefined;
  return {
    component,
    port,
    direction: rule.direction,
    ...(rule.connectionKinds === undefined
      ? {}
      : { connectionKinds: rule.connectionKinds }),
  };
}

/** Validates persisted ports, endpoint closure, direction, kind and exact owner. */
export function validateConnections(
  doc: GraphJsonV1,
  registry: ComponentDefinitionRegistryLike,
): readonly ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const definitions = new Map<string, ComponentDefinitionLike | undefined>();
  for (const [componentPosition, component] of doc.components.entries()) {
    const definition = definitionFor(component, registry);
    definitions.set(component.id, definition);
    if (!definition) {
      issues.push(
        issue(
          "COMPONENT_DEFINITION_NOT_FOUND",
          `Component definition "${component.kind}@${component.version}" is not registered.`,
          `/components/${componentPosition}`,
          { componentId: component.id },
        ),
      );
      continue;
    }
    validatePorts(component, componentPosition, definition, issues);
  }

  const connectionIds = new Set<string>();
  for (const [connectionIndex, connection] of doc.connections.entries()) {
    if (connectionIds.has(connection.id)) {
      issues.push(
        issue(
          "DUPLICATE_CONNECTION_ID",
          `Connection id "${connection.id}" is duplicated.`,
          `/connections/${connectionIndex}/id`,
          { connectionId: connection.id },
        ),
      );
    } else {
      connectionIds.add(connection.id);
    }

    if (
      connection.source.componentId === connection.target.componentId &&
      !isSupportedSelfConnection(doc, connection)
    ) {
      issues.push(
        issue(
          "SELF_CONNECTION_NOT_ALLOWED",
          `Connection "${connection.id}" cannot connect a component to itself.`,
          `/connections/${connectionIndex}`,
          {
            connectionId: connection.id,
            componentId: connection.source.componentId,
          },
        ),
      );
    }

    const source = endpointRule(
      doc,
      connection.source,
      registry,
      "source",
      connectionIndex,
      issues,
    );
    const target = endpointRule(
      doc,
      connection.target,
      registry,
      "target",
      connectionIndex,
      issues,
    );

    if (source && source.direction === "in") {
      issues.push(
        issue(
          "PORT_DIRECTION_INVALID",
          `Source port "${source.port.id}" cannot have direction "in".`,
          `/connections/${connectionIndex}/source/portId`,
          { connectionId: connection.id, componentId: source.component.id },
        ),
      );
    }
    if (target && target.direction === "out") {
      issues.push(
        issue(
          "PORT_DIRECTION_INVALID",
          `Target port "${target.port.id}" cannot have direction "out".`,
          `/connections/${connectionIndex}/target/portId`,
          { connectionId: connection.id, componentId: target.component.id },
        ),
      );
    }
    const sourceAllows =
      source?.connectionKinds === undefined ||
      source.connectionKinds.includes(connection.kind);
    const targetAllows =
      target?.connectionKinds === undefined ||
      target.connectionKinds.includes(connection.kind);
    if (source && target && (!sourceAllows || !targetAllows)) {
      issues.push(
        issue(
          "CONNECTION_KIND_NOT_ALLOWED",
          `Connection kind "${connection.kind}" is not allowed by both endpoint port rules.`,
          `/connections/${connectionIndex}/kind`,
          { connectionId: connection.id },
        ),
      );
    }

    if (source && target) {
      const expectedOwner = connectionOwnerForEndpoints(doc, connection);
      if (connection.ownerId !== expectedOwner) {
        issues.push(
          issue(
            CONNECTION_OWNER_MISMATCH,
            `Connection owner must be "${expectedOwner ?? "null"}" (the semantic enclosing scope).`,
            `/connections/${connectionIndex}/ownerId`,
            { connectionId: connection.id },
          ),
        );
      }
    }
  }

  return Object.freeze(issues);
}
