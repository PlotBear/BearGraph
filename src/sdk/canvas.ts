import type { DiagramThemeId } from "../core/domain/diagram-themes.js";
import type { PropertyChange } from "./pointer.js";
import {
  RendererLifecycle,
  type RendererSettleResult,
} from "../core/render/lifecycle.js";
import { GraphDocument } from "./index.js";
import {
  GraphRenderer,
  type Geometry,
  type Viewport,
} from "../renderer/index.js";
import { SvgExporter, PngExporter } from "../exporters/image.js";
import { MermaidExporter } from "../exporters/mermaid.js";
import { fail } from "../validator/index.js";

export type CanvasState = "idle" | "rendering" | "ready" | "error" | "disposed";
export type CanvasEvent = Readonly<{
  state: CanvasState;
  generation: number;
  revision: number;
  error?: unknown;
}>;
export type CanvasBackend = "svg" | "canvas" | "leafer";
export type CanvasOptions = {
  container: HTMLElement;
  backend?: CanvasBackend;
  onStateChange?: (event: CanvasEvent) => void;
};
export type DrawOptions = { backend?: CanvasBackend; viewport?: Viewport };
export type GeometryProvider =
  | Geometry
  | ((doc: GraphDocument, signal: AbortSignal) => Geometry | Promise<Geometry>);

export function createCanvas(options: CanvasOptions) {
  return new BearGraphCanvas(options);
}

export class BearGraphCanvas {
  readonly #life = new RendererLifecycle();
  readonly #host: HTMLElement;
  readonly #listeners = new Set<(event: CanvasEvent) => void>();
  #state: CanvasState = "idle";
  #current?: {
    doc: GraphDocument;
    geometry: Geometry;
    provider?: GeometryProvider;
  };
  #element?: Element;
  #backend: CanvasBackend;
  #view: Viewport = {};
  #disposing?: Promise<void>;
  constructor(options: CanvasOptions) {
    this.#host = options.container;
    this.#backend = options.backend ?? "canvas";
    if (options.onStateChange) this.subscribe(options.onStateChange);
    this.#life.trackResource({
      kind: "dom",
      id: "surface",
      release: () => {
        if (this.#element?.parentNode === this.#host) this.#element.remove();
        this.#element = undefined;
        this.#current = undefined;
      },
    });
  }
  get state() {
    return this.#state;
  }
  get revision() {
    return this.#life.appliedRevision;
  }
  get document() {
    return this.#require().doc;
  }
  #assertLive() {
    if (this.#life.disposed)
      fail("RENDERER_DISPOSED", "/", "Canvas has been disposed");
  }
  #require() {
    this.#assertLive();
    return this.#current ?? fail("NO_DOCUMENT", "/", "Load a document first");
  }
  subscribe(listener: (event: CanvasEvent) => void) {
    this.#assertLive();
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }
  #notify(state: CanvasState, error?: unknown) {
    this.#state = state;
    const event = Object.freeze({
      state,
      generation: this.#life.generation,
      revision: this.revision,
      error,
    });
    for (const listener of [...this.#listeners]) {
      try {
        listener(event);
      } catch (e) {
        console.error("BearGraph observer failed", e);
      }
    }
  }
  async load(
    input: unknown,
    provider?: GeometryProvider,
    options: DrawOptions = {},
  ): Promise<RendererSettleResult> {
    this.#assertLive();
    const backend = options.backend ?? this.#backend,
      viewport = { ...options.viewport };
    let failure: unknown;
    const ticket = this.#life.beginUpdate({
      revision: this.#life.generation + 1,
      run: async (signal) => {
        const doc =
          input instanceof GraphDocument ? input : new GraphDocument(input);
        const fixed =
          typeof provider === "function" ? provider : structuredClone(provider);
        await Promise.resolve();
        signal.throwIfAborted();
        const geometry =
          typeof fixed === "function"
            ? structuredClone(await fixed(doc, signal))
            : fixed ?? doc.toJSON().geometry ?? {};
        signal.throwIfAborted();
        const graph = doc.toJSON(),
          owner = this.#host.ownerDocument;
        let element: Element;
        if (backend === "svg") {
          const markup = GraphRenderer.svg(graph, geometry, viewport);
          const template = owner.createElement("template");
          template.innerHTML = markup;
          element =
            template.content.firstElementChild ??
            fail("INVALID_SCENE", "/", "Missing SVG");
        } else {
          const canvas = owner.createElement("canvas");
          if (backend === "leafer") {
            await GraphRenderer.leafer(canvas, graph, geometry, viewport);
          } else await GraphRenderer.canvas(canvas, graph, geometry, viewport);
          element = canvas;
        }
        return { doc, provider: fixed, geometry, element };
      },
      apply: ({ doc, geometry, element, provider }) => {
        this.#host.replaceChildren(element);
        this.#element = element;
        this.#backend = backend;
        this.#view = viewport;
        this.#current = { doc, geometry, provider };
      },
      onError: (error) => {
        failure = error;
        return [];
      },
    });
    this.#notify("rendering");
    const outcome = await this.#life.settle(ticket);
    if (ticket.generation === this.#life.generation && !this.#life.disposed) {
      if (outcome === "failed") {
        this.#notify("error", failure);
        throw failure;
      }
      this.#notify(this.#current ? "ready" : "idle");
    }
    return outcome;
  }
  async edit(
    change: (doc: GraphDocument) => GraphDocument,
    provider?: GeometryProvider,
  ) {
    const current = this.#require();
    return this.load(change(current.doc), provider ?? current.provider, {
      viewport: this.#view,
    });
  }
  get(path: string) {
    return this.document.get(path);
  }
  set(path: string, value: unknown) {
    return this.edit((doc) => doc.set(path, value));
  }
  setMany(changes: readonly PropertyChange[]) {
    return this.edit((doc) => doc.setMany(changes));
  }
  unset(path: string) {
    return this.edit((doc) => doc.unset(path));
  }
  setTheme(id: DiagramThemeId, fillOpacity?: number) {
    return this.edit((doc) => doc.setTheme(id, fillOpacity));
  }
  redraw(options: DrawOptions = {}) {
    const current = this.#require();
    return this.load(current.doc, current.provider, {
      viewport: this.#view,
      ...options,
    });
  }
  fit() {
    return this.redraw({ viewport: {} });
  }
  svg() {
    const { doc, geometry } = this.#require();
    return SvgExporter.export(doc.toJSON(), geometry);
  }
  png() {
    const { doc, geometry } = this.#require();
    return PngExporter.export(doc.toJSON(), geometry);
  }
  mermaid() {
    return MermaidExporter.export(this.document.toJSON());
  }
  dispose() {
    if (!this.#disposing) {
      this.#disposing = this.#life.dispose();
      this.#notify("disposed");
      this.#listeners.clear();
    }
    return this.#disposing;
  }
}
