export type RendererLifecycleDiagnostic = {
  readonly code: string;
  readonly severity: "info" | "warning" | "error";
  readonly message: string;
  readonly jsonPointer?: string;
  readonly componentId?: string;
  readonly objectId?: string;
  readonly connectionId?: string;
};

export type RendererResourceKind = "event" | "image" | "dom" | "font";

export interface RendererResource {
  readonly kind: RendererResourceKind;
  readonly id: string;
  release(): void | Promise<void>;
}

export interface RendererUpdateRequest<T> {
  readonly revision: number;
  run(signal: AbortSignal): T | Promise<T>;
  apply?(value: T): void;
  onError?(error: unknown): readonly RendererLifecycleDiagnostic[];
}

export interface RendererUpdateTicket<T> {
  readonly generation: number;
  readonly revision: number;
  readonly signal: AbortSignal;
}

export type RendererSettleResult = "applied" | "stale" | "cancelled" | "failed";

interface TicketState<T> {
  readonly ticket: RendererUpdateTicket<T>;
  readonly request: RendererUpdateRequest<T>;
  readonly controller: AbortController;
  readonly result: Promise<T>;
}

const SUPERSEDED = (
  generation: number,
): Readonly<{ code: "SUPERSEDED"; generation: number }> =>
  Object.freeze({ code: "SUPERSEDED" as const, generation });

const DISPOSED_REASON: Readonly<{ code: "RENDERER_DISPOSED" }> = Object.freeze({
  code: "RENDERER_DISPOSED" as const,
});

function diagnosticFromError(error: unknown): RendererLifecycleDiagnostic {
  return {
    code: "RENDERER_UPDATE_FAILED",
    severity: "error",
    message: error instanceof Error ? error.message : String(error),
  };
}

function isAbortError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "AbortError" || error.name === "DOMException")
  );
}

/**
 * Coordinates asynchronous renderer updates. State is intentionally scoped to one
 * renderer instance; documents and DOM nodes are never stored in module globals.
 */
export class RendererLifecycle {
  #generation = 0;
  #appliedRevision = 0;
  #disposed = false;
  #disposePromise: Promise<void> | undefined;
  #current: TicketState<unknown> | undefined;
  // Discard job data on disposal but remember unclaimed tickets weakly so
  // their first settlement can distinguish cancellation from a foreign ticket.
  #tickets = new WeakMap<object, TicketState<unknown>>();
  readonly #pending = new WeakSet<object>();
  readonly #diagnostics: RendererLifecycleDiagnostic[] = [];
  readonly #resources = new Map<string, RendererResource>();
  readonly #diagnosticListeners = new Set<
    (diagnostic: RendererLifecycleDiagnostic) => void
  >();

  get disposed(): boolean {
    return this.#disposed;
  }

  get appliedRevision(): number {
    return this.#appliedRevision;
  }

  get generation(): number {
    return this.#generation;
  }

  get diagnostics(): readonly RendererLifecycleDiagnostic[] {
    return this.#diagnostics;
  }

  get resources(): ReadonlyMap<string, RendererResource> {
    return this.#resources;
  }

  beginUpdate<T>(request: RendererUpdateRequest<T>): RendererUpdateTicket<T> {
    if (this.#disposed)
      throw new Error("RENDERER_DISPOSED: renderer lifecycle is disposed");
    if (!Number.isFinite(request.revision) || request.revision < 0) {
      throw new Error(
        "INVALID_REVISION: revision must be a non-negative finite number",
      );
    }

    const generation = ++this.#generation;
    if (this.#current) this.#current.controller.abort(SUPERSEDED(generation));

    const controller = new AbortController();
    const ticket = Object.freeze({
      generation,
      revision: request.revision,
      signal: controller.signal,
    });
    let result: Promise<T>;
    try {
      result = Promise.resolve(request.run(controller.signal));
    } catch (error) {
      result = Promise.reject(error);
    }
    // A caller may dispose or defer settlement before the job rejects.
    void result.catch(() => {});
    this.#pending.add(ticket);
    const state: TicketState<T> = { ticket, request, controller, result };
    this.#tickets.set(ticket, state as unknown as TicketState<unknown>);
    this.#current = state as unknown as TicketState<unknown>;
    return ticket;
  }

  async settle<T>(
    ticket: RendererUpdateTicket<T>,
  ): Promise<RendererSettleResult> {
    const state = this.#tickets.get(ticket) as unknown as
      TicketState<T> | undefined;
    if (!this.#pending.delete(ticket)) return "stale";
    if (!state) return this.#disposed ? "cancelled" : "stale";
    try {
      if (ticket.signal.aborted) {
        return this.#disposed || state.request.apply ? "cancelled" : "stale";
      }
      let abort!: () => void;
      const cancelled = new Promise<never>((_, reject) => {
        abort = () => reject(ticket.signal.reason);
        ticket.signal.addEventListener("abort", abort, { once: true });
      });
      const value = await Promise.race([state.result, cancelled]).finally(() =>
        ticket.signal.removeEventListener("abort", abort),
      );
      if (this.#disposed) return "cancelled";
      if (state.ticket.generation !== this.#generation) {
        return state.request.apply ? "cancelled" : "stale";
      }
      if (ticket.revision <= this.#appliedRevision) return "stale";
      state.request.apply?.(value);
      this.#appliedRevision = ticket.revision;
      return "applied";
    } catch (error) {
      if (
        this.#disposed ||
        state.ticket.generation !== this.#generation ||
        isAbortError(error)
      )
        return "cancelled";
      const fallback = Object.freeze([diagnosticFromError(error)]);
      let reported: readonly RendererLifecycleDiagnostic[] | undefined;
      try {
        reported = state.request.onError?.(error);
      } catch (handlerError) {
        reported = [diagnosticFromError(handlerError)];
      }
      const diagnostics = reported && reported.length > 0 ? reported : fallback;
      this.#diagnostics.push(...diagnostics);
      for (const diagnostic of diagnostics) this.#emitDiagnostic(diagnostic);
      return "failed";
    } finally {
      this.#tickets.delete(ticket);
      if (this.#current?.ticket === ticket) this.#current = undefined;
    }
  }

  trackResource(resource: RendererResource): void {
    // Fonts are intentionally not resources: GraphJson stores only fontSizePt.
    if (resource.kind === "font") return;
    if (this.#disposed) throw new Error("RENDERER_DISPOSED");
    this.#resources.set(`${resource.kind}:${resource.id}`, resource);
  }

  async releaseResource(
    resource: Pick<RendererResource, "kind" | "id">,
  ): Promise<void> {
    const key = `${resource.kind}:${resource.id}`;
    const tracked = this.#resources.get(key);
    if (!tracked) return;
    this.#resources.delete(key);
    try {
      await tracked.release();
    } catch (error) {
      this.#report({
        code: "RESOURCE_RELEASE_FAILED",
        severity: "error",
        message: `Failed to release ${tracked.kind}:${tracked.id}: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }

  onDiagnostic(
    listener: (diagnostic: RendererLifecycleDiagnostic) => void,
  ): () => void {
    this.#diagnosticListeners.add(listener);
    return () => {
      this.#diagnosticListeners.delete(listener);
    };
  }

  dispose(reason = "shutdown"): Promise<void> {
    if (this.#disposePromise) return this.#disposePromise;
    this.#disposed = true;
    this.#generation += 1;
    this.#current?.controller.abort(DISPOSED_REASON);
    this.#report({
      code: "RENDERER_DISPOSED",
      severity: "info",
      message: `Renderer disposed: ${reason}`,
    });

    this.#disposePromise = (async () => {
      const tracked = [...this.#resources.values()].reverse();
      this.#resources.clear();
      for (const resource of tracked) {
        try {
          await resource.release();
        } catch (error) {
          this.#report({
            code: "RESOURCE_RELEASE_FAILED",
            severity: "error",
            message: `Failed to release ${resource.kind}:${resource.id}: ${error instanceof Error ? error.message : String(error)}`,
          });
        }
      }
      this.#tickets = new WeakMap();
      this.#diagnosticListeners.clear();
      this.#current = undefined;
    })();
    return this.#disposePromise;
  }

  #report(diagnostic: RendererLifecycleDiagnostic): void {
    this.#diagnostics.push(diagnostic);
    this.#emitDiagnostic(diagnostic);
  }

  #emitDiagnostic(diagnostic: RendererLifecycleDiagnostic): void {
    for (const listener of [...this.#diagnosticListeners]) listener(diagnostic);
  }
}
