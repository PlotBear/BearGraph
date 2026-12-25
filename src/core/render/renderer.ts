import {
  type GraphJsonRendererOptions,
  type GraphJsonRenderer,
  GraphJsonRendererError,
  type RendererComponentResolver,
  type RenderToSvgOptions,
  type RendererSemanticEventType,
  type RendererEventListener,
  type RendererSemanticEvent,
  type RendererObservedDiagnostic,
  GRAPHJSON_RENDERER_PACKAGE_VERSION,
  RENDERER_COMPONENT_RESOLVER_PROTOCOL_VERSION,
  RENDERER_ACCEPTED_SCHEMA_VERSIONS,
} from "./types.js";
import { type ComponentLookup } from "../components/types.js";
import { type GraphJsonV1 } from "../domain/graph-json-v1/types.js";
import { architectureDocumentTextMeasure } from "../model/architecture-text-host.js";
import { RendererLifecycle } from "./lifecycle.js";
import { type SharedLayoutSnapshot } from "../model/v1/layout-snapshot.js";
import { type ValidationIssue as GraphJsonV1Issue } from "../domain/graph-json-v1/diagnostics.js";
import {
  type A11yThemeIssue,
  describeGraphForA11y,
  validateA11yThemeContrast,
} from "./a11y.js";
import { assertRendererProtocol } from "./protocol.js";
import {
  diagnoseRendererResolverMiss,
  validateRendererComponentDefinition,
} from "./component-loader.js";
import { validateGraphJsonV1 } from "../domain/graph-json-v1/validation.js";
import { editModelForFamily } from "../domain/mermaid-families.js";
import { type VectorPart } from "../model/v1/vector-geometry.js";
import { assertCustomRenderingMode } from "../domain/graph-json-v1/rendering-mode.js";
import { renderSvgParts } from "./svg-renderer.js";

interface RenderOptions {
  readonly layout: RenderToSvgOptions["layout"];
  readonly architectureTextMeasure?: RenderToSvgOptions["architectureTextMeasure"];
  readonly resolver: RendererComponentResolver;
  readonly assets?: RenderToSvgOptions["assets"];
}

interface BuiltSurface {
  readonly svg: SVGSVGElement;
  readonly document: GraphJsonV1;
  readonly layout: SharedLayoutSnapshot;
}

interface ComponentPresentation {
  readonly component: GraphJsonV1["components"][number];
  readonly objects: ReadonlyMap<
    string,
    { readonly label: string; readonly type: string }
  >;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function attributes(values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values)
    .map(([name, value]) => ` ${name}="${escapeXml(String(value))}"`)
    .join("");
}

function defaultResolver(
  registry: GraphJsonRendererOptions["registry"],
): RendererComponentResolver {
  return Object.freeze({
    resolve: (lookup: ComponentLookup) => registry.resolve(lookup),
  });
}

/** The protocol has no registry parameter; structured schemas are checked below with the resolved definitions. */
function assertRendererEnvelope(documentValue: GraphJsonV1): void {
  try {
    assertRendererProtocol(documentValue);
  } catch (error) {
    if (error instanceof Error && "issues" in error) {
      const issues = (
        error as { issues: readonly GraphJsonV1Issue[] }
      ).issues.filter(
        (issue) => issue.code !== "COMPONENT_DATA_SCHEMA_UNAVAILABLE",
      );
      if (issues.length === 0) return;
      throw new GraphJsonRendererError(
        "INVALID_GRAPHJSON",
        "GraphJson protocol validation failed",
        issues,
      );
    }
    throw error;
  }
}

function componentPresentations(
  documentValue: GraphJsonV1,
  resolver: RendererComponentResolver,
): ReadonlyMap<string, ComponentPresentation> {
  return new Map(
    documentValue.components.map((component) => {
      const definition = resolver.resolve({
        libraryRef: component.libraryRef,
        kind: component.kind,
        version: component.version,
      });
      if (!definition)
        throw new GraphJsonRendererError(
          "INVALID_GRAPHJSON",
          `No component definition for ${component.kind}`,
        );
      const rows = Array.isArray(component.data.objects)
        ? component.data.objects
        : [];
      const objects = new Map(
        (
          definition.dataSchema.listObjects?.(component.data, {
            componentId: component.id,
          }) ?? []
        ).map((ref) => {
          const row = rows.find(
            (row) => isRecord(row) && row.id === ref.objectId,
          );
          const label = isRecord(row)
            ? [row.label, row.name, row.title, row.text].find(
                (value) => typeof value === "string" && value.length > 0,
              )
            : undefined;
          return [
            ref.objectId,
            {
              label: typeof label === "string" ? label : ref.objectId,
              type: ref.objectType,
            },
          ] as const;
        }),
      );
      return [component.id, { component, objects }] as const;
    }),
  );
}

/**
 * C/D families must be represented by family-owned vector geometry, never by
 * the generic component.bounds/component.text fallback from shared layout.
 * N families may legitimately use that fallback for generic visual nodes.
 * @internal Exported for the production renderer matrix regression tests.
 */
export function assertProductionSemanticClosure(
  documentValue: GraphJsonV1,
  layout: SharedLayoutSnapshot,
): void {
  const family = documentValue.metadata.diagramType;
  if (editModelForFamily(family) === "N") return;
  const issues: GraphJsonV1Issue[] = [];
  for (const [index, component] of documentValue.components.entries()) {
    const componentParts = layout.parts.flatMap((part) => {
      const values: VectorPart[] = [];
      const visit = (value: VectorPart): void => {
        if (value.componentId === component.id) values.push(value);
        if (value.geometry.kind === "group")
          value.geometry.children.forEach(visit);
      };
      visit(part);
      return values.filter((value) => value.componentId === component.id);
    });
    const fallback = componentParts.find(
      (part) =>
        part.role === "component.bounds" || part.role === "component.text",
    );
    if (fallback) {
      issues.push(
        Object.freeze({
          code: "RENDERER_SEMANTIC_GEOMETRY_MISSING",
          severity: "error" as const,
          message: `Semantic root "${component.id}" for ${family} fell back to ${fallback.role}; family-owned vector geometry is required.`,
          jsonPointer: `/components/${index}`,
          componentId: component.id,
        }),
      );
      continue;
    }
    if (!componentParts.some((part) => part.objectId !== undefined)) {
      issues.push(
        Object.freeze({
          code: "RENDERER_SEMANTIC_GEOMETRY_MISSING",
          severity: "error" as const,
          message: `Semantic root "${component.id}" for ${family} produced no identifiable object geometry.`,
          jsonPointer: `/components/${index}`,
          componentId: component.id,
        }),
      );
    }
  }
  if (issues.length > 0) {
    throw new GraphJsonRendererError(
      "INVALID_GRAPHJSON",
      "Semantic renderer geometry is not closed",
      Object.freeze(issues),
    );
  }
}

function partsWithHitRegions(
  parts: readonly VectorPart[],
): readonly VectorPart[] {
  return parts.flatMap((part) => {
    const drawing =
      part.geometry.kind === "group"
        ? {
            ...part,
            geometry: {
              ...part.geometry,
              children: partsWithHitRegions(part.geometry.children),
            },
          }
        : part;
    if (!part.hitRegion) return [drawing];
    const { hitRegion, text: _text, assetId: _assetId, ...hit } = part;
    return [
      drawing,
      {
        ...hit,
        role: "object.hit",
        geometry: hitRegion,
        style: { fill: "transparent", stroke: "none" },
      },
    ];
  });
}

function rendererLayout(
  graph: GraphJsonV1,
  options: RenderOptions,
): SharedLayoutSnapshot {
  const { resolver: registry, architectureTextMeasure } = options;
  if (typeof options.layout !== "function")
    throw new Error("MISSING_LAYOUT: provide a layout callback");
  const snapshot = options.layout(graph, {
    registry,
    ...(architectureTextMeasure ? { architectureTextMeasure } : {}),
  });
  if (snapshot?.documentId !== graph.id)
    throw new Error("INVALID_LAYOUT: document ID mismatch");
  return snapshot;
}

/** @internal Adapts an already computed snapshot; package entry points validate and build it first. */
export function buildSvgMarkup(
  documentValue: GraphJsonV1,
  options: RenderOptions,
  layout = rendererLayout(documentValue, options),
): string {
  assertCustomRenderingMode(documentValue.metadata.renderingMode);
  const a11y = describeGraphForA11y(documentValue);
  const presentations = componentPresentations(documentValue, options.resolver);
  const descriptions = new Map(
    a11y.components.map((component) => [component.id, component]),
  );
  const focusedComponents = new Set<string>();
  const focusedObjects = new Map<string, Set<string>>();
  const focusedPorts = new Map<string, Set<string>>();
  const referencedObjects = new Map<string, Set<string>>();
  const declaredAssets = new Set(documentValue.assets.map((asset) => asset.id));
  const seen = (
    map: Map<string, Set<string>>,
    componentId: string,
    id: string,
  ): boolean => {
    const ids = map.get(componentId) ?? new Set<string>();
    map.set(componentId, ids);
    const exists = ids.has(id);
    ids.add(id);
    return exists;
  };
  const objectAttributes = (componentId: string, objectId: string): string => {
    seen(referencedObjects, componentId, objectId);
    const object = presentations.get(componentId)?.objects.get(objectId);
    return attributes({
      role: "img",
      tabindex: seen(focusedObjects, componentId, objectId) ? -1 : 0,
      "aria-label": object?.label ?? objectId,
      ...(object ? { "data-graphjson-object-type": object.type } : {}),
    });
  };
  const componentGroup = (componentId: string): string => {
    const presentation = presentations.get(componentId)!;
    const description = descriptions.get(componentId)!;
    const tabindex = focusedComponents.has(componentId)
      ? -1
      : description.tabindex;
    focusedComponents.add(componentId);
    return (
      "<g" +
      attributes({
        "data-graphjson-component-id": componentId,
        "data-graphjson-kind": presentation.component.kind,
        role: description.role,
        tabindex,
        "aria-label": description.label,
        ...(description.description
          ? { "aria-description": description.description }
          : {}),
      }) +
      ">"
    );
  };
  const decorate = (part: VectorPart, index: string): string => {
    const parts: VectorPart[] = [];
    const flatten = (value: VectorPart): void => {
      parts.push(value);
      if (value.geometry.kind === "group")
        value.geometry.children.forEach(flatten);
    };
    flatten(part);
    let cursor = 0;
    let imageIndex = 0;
    let clipIndex = 0;
    const images = parts.filter((value) => value.geometry.kind === "image");
    return (
      renderSvgParts([part])
        // Each call shares the serializer but needs a distinct clip namespace.
        .replace(
          /<defs><clipPath id="graphjson-clip-(\d+)">([\s\S]*?)<\/clipPath><\/defs><g clip-path="url\(#graphjson-clip-\1\)">/g,
          (_match, _id: string, path: string) => {
            const id = `graphjson-clip-${index}-${clipIndex++}`;
            return `<defs><clipPath id="${id}">${path}</clipPath></defs><g clip-path="url(#${id})">`;
          },
        )
        .replace(/<g data-graphjson-component-id="[^"]*"[^>]*>/g, (opening) => {
          // A specialized serializer may omit a presentation-only group (for
          // example the Sequence marker viewport). Match emitted identity before
          // advancing so the following object's a11y metadata cannot shift.
          while (cursor < parts.length) {
            const candidate = parts[cursor]!;
            const identity = {
              "data-graphjson-component-id": candidate.componentId,
              "data-graphjson-role": candidate.role,
              "data-graphjson-object-id": candidate.objectId,
              "data-graphjson-port-id": candidate.portId,
            };
            if (
              Object.entries(identity).every(([name, value]) =>
                value === undefined
                  ? !opening.includes(` ${name}=`)
                  : opening.includes(attributes({ [name]: value })),
              )
            )
              break;
            cursor++;
          }
          if (cursor >= parts.length)
            throw new Error("RENDERER_PART_IDENTITY_MISMATCH");
          const value = parts[cursor++]!;
          let extra = "";
          if (value.role.startsWith("connection."))
            extra += attributes({ "pointer-events": "none" });
          if (value.portId !== undefined)
            extra += attributes({
              tabindex: seen(focusedPorts, value.componentId, value.portId)
                ? -1
                : 0,
            });
          else if (value.objectId !== undefined)
            extra += objectAttributes(value.componentId, value.objectId);
          if (value.role === "object.hit")
            extra += attributes({ "pointer-events": "all" });
          if (value.assetId !== undefined)
            extra += attributes({ "data-graphjson-asset-id": value.assetId });
          return opening.slice(0, -1) + extra + ">";
        })
        .replace(/<image\b[^>]*\/>/g, (image) => {
          const value = images[imageIndex++]!;
          const href =
            value.assetId && declaredAssets.has(value.assetId)
              ? options.assets?.resolve(value.assetId)
              : undefined;
          // Resources are explicit resolver results, never strings inferred from business data.
          if (
            typeof href !== "string" ||
            !/^(?:https?:\/\/|blob:|data:image\/(?:png|jpeg|gif|webp|svg\+xml);base64,|\.{0,2}\/)/i.test(
              href,
            )
          )
            return image;
          return image.slice(0, -2) + attributes({ href }) + "/>";
        })
    );
  };

  const content: string[] = [];
  let openComponent: string | undefined;
  for (const [index, part] of partsWithHitRegions(layout.parts).entries()) {
    const componentId = presentations.has(part.componentId)
      ? part.componentId
      : undefined;
    if (componentId !== openComponent) {
      if (openComponent !== undefined) content.push("</g>");
      if (componentId !== undefined) content.push(componentGroup(componentId));
      openComponent = componentId;
    }
    content.push(decorate(part, String(index)));
  }
  if (openComponent !== undefined) content.push("</g>");
  for (const [componentId, presentation] of presentations) {
    const missing = [...presentation.objects].filter(
      ([objectId]) => !referencedObjects.get(componentId)?.has(objectId),
    );
    if (focusedComponents.has(componentId) && missing.length === 0) continue;
    content.push(componentGroup(componentId));
    // Schema-declared objects without draw parts retain semantic/focus references;
    // Schema-declared objects without family vector parts retain semantic focus references.
    for (const [objectId, object] of missing)
      content.push(
        "<g" +
          attributes({
            "data-graphjson-component-id": componentId,
            "data-graphjson-object-id": objectId,
          }) +
          objectAttributes(componentId, objectId) +
          "><title>" +
          escapeXml(object.label) +
          "</title></g>",
      );
    content.push("</g>");
  }
  const background =
    documentValue.page.background ?? documentValue.theme.tokens.background;
  const safeBackground =
    typeof background === "string" &&
    /^(?:#[0-9a-f]{3,8}|(?:rgb|rgba|hsl|hsla)\([0-9.,%+\-\s]+\)|[a-z]{3,20})$/i.test(
      background,
    )
      ? background
      : "#ffffff";
  return (
    "<svg" +
    attributes({
      xmlns: "http://www.w3.org/2000/svg",
      role: a11y.role,
      "aria-labelledby": a11y.titleId,
      "aria-describedby": a11y.descriptionId,
      "aria-label": a11y.label,
      viewBox: `0 0 ${documentValue.page.width} ${documentValue.page.height}`,
      width: documentValue.page.width,
      height: documentValue.page.height,
      "data-graphjson-document-id": documentValue.id,
      "data-graphjson-schema-version": documentValue.schemaVersion,
    }) +
    "><title" +
    attributes({ id: a11y.titleId }) +
    ">" +
    escapeXml(a11y.label) +
    "</title><desc" +
    attributes({ id: a11y.descriptionId }) +
    ">" +
    escapeXml(a11y.description) +
    "</desc><rect" +
    attributes({
      x: 0,
      y: 0,
      width: documentValue.page.width,
      height: documentValue.page.height,
      fill: safeBackground,
    }) +
    "/>" +
    content.join("") +
    "</svg>"
  );
}

function buildSurface(
  documentValue: GraphJsonV1,
  options: RenderOptions,
): BuiltSurface {
  const layout = rendererLayout(documentValue, options);
  assertProductionSemanticClosure(documentValue, layout);
  const markup = buildSvgMarkup(documentValue, options, layout);
  const parsed = new DOMParser().parseFromString(
    markup,
    "image/svg+xml",
  ).documentElement;
  if (
    !(parsed instanceof SVGSVGElement) ||
    parsed.querySelector("parsererror")
  ) {
    throw new GraphJsonRendererError(
      "RENDERER_FAILURE",
      "Generated SVG could not be parsed",
    );
  }
  return { svg: parsed, document: documentValue, layout };
}

async function validateRendererDocument(
  documentValue: GraphJsonV1,
  options: RenderToSvgOptions,
  resolver: RendererComponentResolver,
): Promise<{
  readonly document: GraphJsonV1;
  readonly definitions: ReadonlyMap<
    string,
    NonNullable<ReturnType<RendererComponentResolver["resolve"]>>
  >;
}> {
  try {
    assertRendererEnvelope(documentValue);
  } catch (error) {
    if (error instanceof Error && "issues" in error) {
      throw new GraphJsonRendererError(
        "INVALID_GRAPHJSON",
        "GraphJson protocol validation failed",
        (error as { issues: readonly GraphJsonV1Issue[] }).issues,
      );
    }
    throw error;
  }

  const issues: GraphJsonV1Issue[] = [];
  const definitions = new Map<
    string,
    NonNullable<ReturnType<RendererComponentResolver["resolve"]>>
  >();
  for (const [index, component] of documentValue.components.entries()) {
    const lookup = {
      libraryRef: component.libraryRef,
      kind: component.kind,
      version: component.version,
    };
    let definition: ReturnType<RendererComponentResolver["resolve"]>;
    try {
      definition = resolver.resolve(lookup);
    } catch (error) {
      if (error instanceof Error && "issues" in error) {
        issues.push(
          ...(error as { issues: readonly GraphJsonV1Issue[] }).issues.map(
            (issue) => ({
              code: issue.code,
              severity: "error" as const,
              message: issue.message,
              jsonPointer: issue.jsonPointer,
              componentId: component.id,
            }),
          ),
        );
        continue;
      }
      throw error;
    }
    if (!definition) {
      issues.push(
        ...diagnoseRendererResolverMiss(lookup, options.registry, index).map(
          (issue) => ({
            code: issue.code,
            severity: "error" as const,
            message: issue.message,
            jsonPointer: issue.jsonPointer,
            componentId: component.id,
          }),
        ),
      );
      continue;
    }
    const definitionIssues = validateRendererComponentDefinition(
      definition,
      lookup,
      index,
    );
    if (definitionIssues.length > 0) {
      issues.push(
        ...definitionIssues.map((issue) => ({
          code: issue.code,
          severity: "error" as const,
          message: issue.message,
          jsonPointer: issue.jsonPointer,
          componentId: component.id,
        })),
      );
      continue;
    }
    definitions.set(component.id, definition);
  }
  if (issues.length > 0)
    throw new GraphJsonRendererError(
      "INVALID_GRAPHJSON",
      "GraphJson component resolution failed",
      Object.freeze([...issues]),
    );

  const structural = validateGraphJsonV1(documentValue, { registry: resolver });
  if (!structural.valid) {
    throw new GraphJsonRendererError(
      "INVALID_GRAPHJSON",
      "GraphJson validation failed",
      structural.issues,
    );
  }

  for (const [index, component] of structural.value.components.entries()) {
    const definition = definitions.get(component.id);
    if (!definition) continue;
    const data = definition.dataSchema.validate(component.data, {
      ...(typeof component.layout.nodeShape === "string"
        ? { nodeShape: component.layout.nodeShape }
        : {}),
      componentId: component.id,
      jsonPointer: `/components/${index}/data`,
    });
    if (!data.valid) {
      issues.push(
        ...data.issues.map((issue) => {
          const runtimeIssue = issue as typeof issue & {
            readonly jsonPointer?: string;
            readonly componentId?: string;
            readonly objectId?: string;
            readonly connectionId?: string;
          };
          return {
            code: runtimeIssue.code,
            severity: "error" as const,
            message: runtimeIssue.message,
            jsonPointer:
              runtimeIssue.jsonPointer ?? `/components/${index}/data`,
            componentId: runtimeIssue.componentId ?? component.id,
            ...(runtimeIssue.objectId === undefined
              ? {}
              : { objectId: runtimeIssue.objectId }),
            ...(runtimeIssue.connectionId === undefined
              ? {}
              : { connectionId: runtimeIssue.connectionId }),
          };
        }),
      );
    }
  }
  if (issues.length > 0)
    throw new GraphJsonRendererError(
      "INVALID_GRAPHJSON",
      "GraphJson data validation failed",
      Object.freeze([...issues]),
    );
  return { document: structural.value, definitions };
}

export async function renderToSvg(
  documentValue: GraphJsonV1,
  options: RenderToSvgOptions,
): Promise<string> {
  const resolver = options.resolver ?? defaultResolver(options.registry);
  const validated = await validateRendererDocument(
    documentValue,
    options,
    resolver,
  );
  await Promise.resolve();
  const layout = rendererLayout(validated.document, {
    layout: options.layout,
    resolver,
    architectureTextMeasure: options.architectureTextMeasure,
  });
  assertProductionSemanticClosure(validated.document, layout);
  return buildSvgMarkup(
    validated.document,
    { layout: options.layout, resolver, assets: options.assets },
    layout,
  );
}

export async function createGraphJsonRenderer(
  options: GraphJsonRendererOptions,
): Promise<GraphJsonRenderer> {
  if (!(options.container instanceof HTMLElement))
    throw new GraphJsonRendererError(
      "INVALID_OPTIONS",
      "container must be an HTMLElement",
    );
  if (!options.registry || typeof options.registry.resolve !== "function")
    throw new GraphJsonRendererError(
      "INVALID_OPTIONS",
      "registry must implement resolve",
    );
  const resolver = options.resolver ?? defaultResolver(options.registry);
  const surfaceOptions = (graph: GraphJsonV1): RenderOptions => ({
    layout: options.layout,
    resolver,
    assets: options.assets,
    architectureTextMeasure:
      options.architectureTextMeasure ??
      (graph.metadata.diagramType === "architecture"
        ? architectureDocumentTextMeasure(options.container.ownerDocument)
        : undefined),
  });
  const lifecycle = new RendererLifecycle();
  const listeners = new Map<
    RendererSemanticEventType,
    Set<RendererEventListener>
  >();
  let surface: BuiltSurface | undefined;
  let updateSequence = 0;
  let inFlight = 0;
  let disposePromise: Promise<void> | undefined;

  const emit = (event: RendererSemanticEvent): void => {
    if (lifecycle.disposed) return;
    for (const listener of listeners.get(event.type) ?? []) listener(event);
  };

  const reportIssue = (issue: GraphJsonV1Issue | A11yThemeIssue): void => {
    const details = issue as Partial<GraphJsonV1Issue>;
    const observed: RendererObservedDiagnostic = Object.freeze({
      kind: "diagnostic",
      code: issue.code,
      severity: issue.severity,
      message: issue.message,
      jsonPointer: issue.jsonPointer,
      ...(details.componentId === undefined
        ? {}
        : { componentId: details.componentId }),
      ...(details.objectId === undefined ? {} : { objectId: details.objectId }),
      ...(details.connectionId === undefined
        ? {}
        : { connectionId: details.connectionId }),
    });
    options.observers?.onDiagnostic?.(observed);
  };
  const reportState = (state: "idle" | "updating" | "disposed"): void => {
    options.observers?.onStateChange?.(
      Object.freeze({
        kind: "state",
        state,
        appliedRevision: lifecycle.appliedRevision,
        generation: lifecycle.generation,
      }),
    );
  };
  const beginObservedUpdate = (): void => {
    inFlight += 1;
    reportState("updating");
  };
  const finishObservedUpdate = (): void => {
    inFlight = Math.max(0, inFlight - 1);
    if (inFlight === 0 && !lifecycle.disposed) reportState("idle");
  };

  const findReference = (
    target: EventTarget | null,
  ):
    | {
        componentId: string;
        objectId: string | null;
        portId: string | null;
        type: RendererSemanticEventType;
      }
    | undefined => {
    if (!(target instanceof Element)) return undefined;
    const port = target.closest("[data-graphjson-port-id]");
    const object = target.closest("[data-graphjson-object-id]");
    const component = target.closest("[data-graphjson-component-id]");
    if (!(component instanceof Element)) return undefined;
    return {
      componentId: component.getAttribute("data-graphjson-component-id") ?? "",
      objectId: object?.getAttribute("data-graphjson-object-id") ?? null,
      portId: port?.getAttribute("data-graphjson-port-id") ?? null,
      type: port ? "portClick" : object ? "objectClick" : "componentClick",
    };
  };

  const onClick = (event: MouseEvent): void => {
    const reference = findReference(event.target);
    if (!reference) return;
    emit(
      Object.freeze({
        type: reference.type,
        componentId: reference.componentId,
        objectId: reference.objectId,
        portId: reference.portId,
      }),
    );
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const reference = findReference(event.target);
    if (!reference) return;
    event.preventDefault();
    emit(
      Object.freeze({
        type: reference.portId
          ? "portClick"
          : reference.objectId
            ? "objectClick"
            : "componentActivate",
        componentId: reference.componentId,
        objectId: reference.objectId,
        portId: reference.portId,
      }),
    );
  };

  const validate = (next: GraphJsonV1): readonly GraphJsonV1Issue[] => {
    try {
      assertRendererEnvelope(next);
    } catch (error) {
      if (error instanceof Error && "issues" in error)
        return (error as { issues: readonly GraphJsonV1Issue[] }).issues;
      throw error;
    }

    const issues: GraphJsonV1Issue[] = [];
    const definitions = new Map<
      string,
      NonNullable<ReturnType<RendererComponentResolver["resolve"]>>
    >();
    for (const [index, component] of next.components.entries()) {
      const lookup = {
        libraryRef: component.libraryRef,
        kind: component.kind,
        version: component.version,
      };
      let definition: ReturnType<RendererComponentResolver["resolve"]>;
      try {
        definition = resolver.resolve(lookup);
      } catch (error) {
        if (error instanceof Error && "issues" in error) {
          issues.push(
            ...(error as { issues: readonly GraphJsonV1Issue[] }).issues.map(
              (issue) => ({
                code: issue.code,
                severity: "error" as const,
                message: issue.message,
                jsonPointer: issue.jsonPointer,
                componentId: component.id,
              }),
            ),
          );
          continue;
        }
        throw error;
      }
      if (!definition) {
        issues.push(
          ...diagnoseRendererResolverMiss(lookup, options.registry, index).map(
            (issue) => ({
              code: issue.code,
              severity: "error" as const,
              message: issue.message,
              jsonPointer: issue.jsonPointer,
              componentId: component.id,
            }),
          ),
        );
        continue;
      }
      const definitionIssues = validateRendererComponentDefinition(
        definition,
        lookup,
        index,
      );
      if (definitionIssues.length > 0) {
        issues.push(
          ...definitionIssues.map((issue) => ({
            code: issue.code,
            severity: "error" as const,
            message: issue.message,
            jsonPointer: issue.jsonPointer,
            componentId: component.id,
          })),
        );
        continue;
      }
      definitions.set(component.id, definition);
    }
    if (issues.length > 0) return Object.freeze([...issues]);

    const structural = validateGraphJsonV1(next, { registry: resolver });
    if (!structural.valid) return structural.issues;

    for (const [index, component] of structural.value.components.entries()) {
      const definition = definitions.get(component.id);
      if (!definition) continue;
      const data = definition.dataSchema.validate(component.data, {
        ...(typeof component.layout.nodeShape === "string"
          ? { nodeShape: component.layout.nodeShape }
          : {}),
        componentId: component.id,
        jsonPointer: `/components/${index}/data`,
      });
      if (!data.valid) {
        issues.push(
          ...data.issues.map((issue) => {
            const runtimeIssue = issue as typeof issue & {
              readonly jsonPointer?: string;
              readonly componentId?: string;
              readonly objectId?: string;
              readonly connectionId?: string;
            };
            return {
              code: runtimeIssue.code,
              severity: "error" as const,
              message: runtimeIssue.message,
              jsonPointer:
                runtimeIssue.jsonPointer ?? `/components/${index}/data`,
              componentId: runtimeIssue.componentId ?? component.id,
              ...(runtimeIssue.objectId === undefined
                ? {}
                : { objectId: runtimeIssue.objectId }),
              ...(runtimeIssue.connectionId === undefined
                ? {}
                : { connectionId: runtimeIssue.connectionId }),
            };
          }),
        );
      }
    }
    return Object.freeze([...issues]);
  };

  const install = (built: BuiltSurface): void => {
    // Building happens off the container; only the latest ticket may replace it.
    options.container.replaceChildren(built.svg);
    surface = built;
  };

  if (options.initialDocument) {
    const issues = validate(options.initialDocument);
    if (issues.length > 0)
      throw new GraphJsonRendererError(
        "INVALID_GRAPHJSON",
        "GraphJson validation failed",
        issues,
      );
    install(
      buildSurface(
        options.initialDocument,
        surfaceOptions(options.initialDocument),
      ),
    );
  }
  options.container.addEventListener("click", onClick);
  options.container.addEventListener("keydown", onKeyDown);
  lifecycle.trackResource({
    kind: "event",
    id: "container-click",
    release: () => {
      options.container.removeEventListener("click", onClick);
    },
  });
  lifecycle.trackResource({
    kind: "event",
    id: "container-keydown",
    release: () => {
      options.container.removeEventListener("keydown", onKeyDown);
    },
  });
  lifecycle.trackResource({
    kind: "dom",
    id: "mounted-surface",
    release: () => {
      options.container.replaceChildren();
      surface = undefined;
    },
  });
  const publicRenderer: GraphJsonRenderer = {
    packageVersion: GRAPHJSON_RENDERER_PACKAGE_VERSION,
    protocolVersion: RENDERER_COMPONENT_RESOLVER_PROTOCOL_VERSION,
    acceptedSchemaVersions: RENDERER_ACCEPTED_SCHEMA_VERSIONS,
    get disposed() {
      return lifecycle.disposed;
    },
    async update(next) {
      if (lifecycle.disposed)
        throw new GraphJsonRendererError(
          "RENDERER_DISPOSED",
          "Renderer has been disposed",
        );
      beginObservedUpdate();
      const revision = ++updateSequence;
      let failedIssues: readonly GraphJsonV1Issue[] = Object.freeze([]);
      try {
        const issues = validate(next);
        if (issues.length > 0) {
          for (const issue of issues) reportIssue(issue);
          return Object.freeze([...issues]);
        }
        const contrast = validateA11yThemeContrast(next.theme);
        const ticket = lifecycle.beginUpdate({
          revision,
          run: async (signal) => {
            await Promise.resolve();
            if (signal.aborted)
              throw new DOMException(
                "Renderer update superseded",
                "AbortError",
              );
            return buildSurface(next, surfaceOptions(next));
          },
          apply: (built) => {
            install(built);
            for (const issue of contrast) reportIssue(issue);
          },
          onError: (error) => {
            const issues =
              error instanceof GraphJsonRendererError && error.issues.length > 0
                ? error.issues
                : [
                    {
                      code: "RENDERER_UPDATE_FAILED" as const,
                      severity: "error" as const,
                      message:
                        error instanceof Error ? error.message : String(error),
                      jsonPointer: "/",
                    },
                  ];
            failedIssues = Object.freeze([...issues]);
            return Object.freeze(
              issues.map((issue) => ({
                code: issue.code,
                severity: issue.severity,
                message: issue.message,
                jsonPointer: issue.jsonPointer,
                ...(issue.componentId === undefined
                  ? {}
                  : { componentId: issue.componentId }),
                ...(issue.objectId === undefined
                  ? {}
                  : { objectId: issue.objectId }),
                ...(issue.connectionId === undefined
                  ? {}
                  : { connectionId: issue.connectionId }),
              })),
            );
          },
        });
        const outcome = await lifecycle.settle(ticket);
        if (outcome === "failed") return failedIssues;
        return Object.freeze([]);
      } finally {
        finishObservedUpdate();
      }
    },
    on(type, listener) {
      if (lifecycle.disposed) return () => {};
      const group = listeners.get(type) ?? new Set();
      group.add(listener);
      listeners.set(type, group);
      return (): void => {
        group.delete(listener);
      };
    },
    dispose() {
      if (disposePromise) return disposePromise;
      listeners.clear();
      disposePromise = (async () => {
        await lifecycle.dispose();
        reportState("disposed");
      })();
      return disposePromise;
    },
  };
  return Object.freeze(publicRenderer);
}

/** Idempotent cleanup helper for hosts that keep the renderer as an optional resource. */
export function disposeGraphJsonRenderer(
  renderer: Pick<GraphJsonRenderer, "dispose">,
): Promise<void> {
  return renderer.dispose();
}
