import { getProperty, setProperty, type PropertyChange } from "./pointer.js";
import {
  getDiagramTheme,
  type DiagramThemeId,
} from "../core/domain/diagram-themes.js";
export type { PropertyChange } from "./pointer.js";
import { GraphValidator, fail } from "../validator/index.js";
import type { Graph, Node, Edge, Data } from "../spec/index.js";
export class GraphDocument {
  readonly #graph: Graph;
  constructor(input: unknown) {
    this.#graph = structuredClone(GraphValidator.read(input));
  }
  get(path: string): unknown {
    return getProperty(this.#graph, path);
  }
  set(path: string, value: unknown) {
    return this.setMany([{ path, value }]);
  }
  unset(path: string) {
    return this.setMany([{ path, remove: true }]);
  }
  setMany(changes: readonly PropertyChange[]) {
    return this.edit((draft) => {
      for (const change of changes) setProperty(draft, change);
    });
  }
  setTheme(id: DiagramThemeId, fillOpacity?: number) {
    if (!getDiagramTheme(id))
      fail("UNKNOWN_THEME", "/metadata/diagramTheme/id", String(id));
    return this.set("/metadata/diagramTheme", {
      id,
      version: 1,
      ...(fillOpacity === undefined ? {} : { fillOpacity }),
    });
  }
  static create(id: string, width = 960, height = 540) {
    return new GraphDocument({
      format: "beargraph",
      schemaVersion: 1,
      id,
      page: { width, height },
      metadata: { diagramType: "flowchart" },
      libraries: { basic: { package: "basic", version: "1" } },
      theme: { tokens: {}, text: { fontSizePt: 12 } },
      components: [],
      connections: [],
      assets: [],
    });
  }
  static parse(json: string) {
    let value: unknown;
    try {
      value = JSON.parse(json);
    } catch {
      fail("JSON_SYNTAX", "/", "Invalid JSON text");
    }
    return new GraphDocument(value);
  }
  toJSON() {
    return structuredClone(this.#graph);
  }
  serialize() {
    return JSON.stringify(this.#graph);
  }
  node(id: string) {
    return structuredClone(this.#graph.components.find((n) => n.id === id));
  }
  edge(id: string) {
    return structuredClone(this.#graph.connections.find((e) => e.id === id));
  }
  object(componentId: string, objectId: string): Data | undefined {
    const items = this.node(componentId)?.data.objects;
    return Array.isArray(items)
      ? items.find((o) => o?.id === objectId)
      : undefined;
  }
  updateObject(componentId: string, objectId: string, patch: Data) {
    return this.edit((g) => {
      const node =
        g.components.find((n) => n.id === componentId) ??
        fail("UNKNOWN_COMPONENT", "/components", componentId);
      const items = node.data.objects;
      const item =
        Array.isArray(items) && items.find((o) => o?.id === objectId);
      if (!item)
        fail(
          "UNKNOWN_OBJECT",
          "/components/" + g.components.indexOf(node) + "/data/objects",
          objectId,
        );
      Object.assign(item, patch, { id: objectId });
    });
  }
  addObject(componentId: string, object: Data & { id: string }) {
    return this.edit((g) => {
      const node =
        g.components.find((n) => n.id === componentId) ??
        fail("UNKNOWN_COMPONENT", "/components", componentId);
      const objects = node.data.objects;
      if (!Array.isArray(objects))
        fail("UNSUPPORTED_COMPONENT", "/components", componentId);
      objects.push(object);
    });
  }
  removeObject(componentId: string, objectId: string) {
    return this.edit((g) => {
      const node =
        g.components.find((n) => n.id === componentId) ??
        fail("UNKNOWN_COMPONENT", "/components", componentId);
      const objects = node.data.objects;
      if (!Array.isArray(objects) || !objects.some((o) => o?.id === objectId))
        fail("UNKNOWN_OBJECT", "/components", objectId);
      if (objects.some((o) => o?.parentId === objectId))
        fail("OBJECT_IN_USE", "/components", objectId);
      node.data.objects = objects.filter((o) => o?.id !== objectId);
      if (node.style.objects) delete node.style.objects[objectId];
    });
  }
  transaction(change: (draft: Graph) => void) {
    return this.edit(change);
  }
  private edit(fn: (graph: Graph) => void) {
    const next = this.toJSON();
    fn(next);
    if (next.format !== "beargraph")
      fail("SCHEMA", "/format", "Expected beargraph");
    return new GraphDocument(next);
  }
  addNode(n: Node) {
    return this.edit((g) => g.components.push(n));
  }
  addEdge(e: Edge) {
    return this.edit((g) => g.connections.push(e));
  }
  updateNode(id: string, patch: Partial<Omit<Node, "id">>) {
    return this.edit((g) =>
      Object.assign(
        g.components.find((n) => n.id === id) ??
          fail("UNKNOWN_COMPONENT", "/components", id),
        patch,
        { id },
      ),
    );
  }
  updateEdge(id: string, patch: Partial<Omit<Edge, "id">>) {
    return this.edit((g) =>
      Object.assign(
        g.connections.find((e) => e.id === id) ??
          fail("UNKNOWN_EDGE", "/connections", id),
        patch,
        { id },
      ),
    );
  }
  removeEdge(id: string) {
    return this.edit((g) => {
      if (!this.edge(id)) fail("UNKNOWN_EDGE", "/connections", id);
      g.connections = g.connections.filter((e) => e.id !== id);
    });
  }
  removeNode(id: string) {
    return this.edit((g) => {
      if (!this.node(id)) fail("UNKNOWN_COMPONENT", "/components", id);
      g.components = g.components.filter((n) => n.id !== id);
    });
  }
}
