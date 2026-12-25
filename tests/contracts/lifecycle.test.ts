import assert from "node:assert/strict";
import { test } from "vitest";
import { RendererLifecycle } from "../../src/core/render/lifecycle.js";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test("lifecycle: late result cannot overwrite a newer update", async () => {
  const lifecycle = new RendererLifecycle();
  const older = deferred<{ revision: number }>();
  const latest = deferred<{ revision: number }>();
  const oldTicket = lifecycle.beginUpdate({
    revision: 1,
    run: () => older.promise,
  });
  const latestTicket = lifecycle.beginUpdate({
    revision: 2,
    run: () => latest.promise,
  });

  older.resolve({ revision: 1 });
  assert.equal(await lifecycle.settle(oldTicket), "stale");
  assert.equal(lifecycle.appliedRevision, 0);

  latest.resolve({ revision: 2 });
  assert.equal(await lifecycle.settle(latestTicket), "applied");
  assert.equal(lifecycle.appliedRevision, 2);
});

test("lifecycle: beginUpdate aborts the previous operation synchronously", () => {
  const lifecycle = new RendererLifecycle();
  const first = lifecycle.beginUpdate({
    revision: 1,
    run: () => new Promise(() => {}),
  });
  assert.equal(first.signal.aborted, false);
  const second = lifecycle.beginUpdate({
    revision: 2,
    run: () => new Promise(() => {}),
  });
  assert.equal(first.signal.aborted, true);
  assert.equal(second.signal.aborted, false);
  assert.deepEqual(first.signal.reason, { code: "SUPERSEDED", generation: 2 });
  lifecycle.dispose();
});

test("lifecycle: stale and cancelled runs never invoke success", async () => {
  const lifecycle = new RendererLifecycle();
  const applied: number[] = [];
  const first = lifecycle.beginUpdate({
    revision: 1,
    run: async (signal) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return { revision: 1, signalAborted: signal.aborted };
    },
    apply() {
      applied.push(1);
    },
  });
  const second = lifecycle.beginUpdate({
    revision: 2,
    run: async () => ({ revision: 2 }),
    apply() {
      applied.push(2);
    },
  });
  assert.equal(await lifecycle.settle(first), "cancelled");
  assert.equal(await lifecycle.settle(second), "applied");
  assert.deepEqual(applied, [2]);
});

test("lifecycle: dispose is idempotent, rejects late results and releases every resource once", async () => {
  const lifecycle = new RendererLifecycle();
  const releaseOrder: string[] = [];
  lifecycle.trackResource({
    kind: "event",
    id: "listener",
    release: () => {
      releaseOrder.push("event");
    },
  });
  lifecycle.trackResource({
    kind: "image",
    id: "asset",
    release: () => {
      releaseOrder.push("image");
    },
  });
  lifecycle.trackResource({
    kind: "dom",
    id: "surface",
    release: () => {
      releaseOrder.push("dom");
    },
  });
  lifecycle.trackResource(
    Object.freeze({
      kind: "font",
      id: "ignored",
      release: () => {
        releaseOrder.push("font");
      },
    }) as never,
  );
  const ticket = lifecycle.beginUpdate({
    revision: 1,
    run: async () => new Promise((resolve) => setTimeout(resolve, 20)),
    apply() {
      throw new Error("late result must not be applied");
    },
  });

  const firstDispose = lifecycle.dispose("test shutdown");
  const secondDispose = lifecycle.dispose("duplicate shutdown");
  assert.equal(
    firstDispose,
    secondDispose,
    "dispose returns the same completion",
  );
  await firstDispose;
  assert.equal(await lifecycle.settle(ticket), "cancelled");
  assert.equal(lifecycle.disposed, true);
  assert.equal(ticket.signal.aborted, true);
  assert.deepEqual(releaseOrder, ["dom", "image", "event"]);
  assert.equal(lifecycle.resources.size, 0);
  assert.deepEqual(lifecycle.diagnostics.at(-1), {
    code: "RENDERER_DISPOSED",
    severity: "info",
    message: "Renderer disposed: test shutdown",
  });
});

test("lifecycle: a failed run is recorded as a diagnostic and never releases resources twice", async () => {
  const lifecycle = new RendererLifecycle();
  const releases: string[] = [];
  const ticket = lifecycle.beginUpdate({
    revision: 4,
    run: async () => {
      throw new Error("layout exploded");
    },
    onError(error) {
      lifecycle.trackResource({
        kind: "dom",
        id: "partial",
        release: () => {
          releases.push("partial");
        },
      });
      return [
        {
          code: "LAYOUT_FAILED",
          severity: "error",
          message: String((error as Error).message),
          jsonPointer: "/",
        },
      ];
    },
  });
  assert.equal(await lifecycle.settle(ticket), "failed");
  assert.equal(lifecycle.appliedRevision, 0);
  assert.equal(lifecycle.diagnostics.at(-1)?.code, "LAYOUT_FAILED");
  await lifecycle.dispose();
  assert.deepEqual(releases, ["partial"]);
});

test("lifecycle: applied revision is monotonic for the same generation", async () => {
  const lifecycle = new RendererLifecycle();
  const first = lifecycle.beginUpdate({
    revision: 5,
    run: async () => ({ revision: 5 }),
  });
  assert.equal(await lifecycle.settle(first), "applied");
  const duplicate = lifecycle.beginUpdate({
    revision: 4,
    run: async () => ({ revision: 4 }),
  });
  assert.equal(await lifecycle.settle(duplicate), "stale");
  assert.equal(lifecycle.appliedRevision, 5);
  await lifecycle.dispose();
});

test("discarding a rejected job during teardown preserves cancellation and isolation", async () => {
  const life = new RendererLifecycle();
  const pending = deferred<number>();
  const ticket = life.beginUpdate({ revision: 1, run: () => pending.promise });
  const other = new RendererLifecycle();
  await life.dispose();
  pending.reject(new Error("late result"));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(await other.settle(ticket), "stale");
  assert.equal(await life.settle(ticket), "cancelled");
  assert.equal(await life.settle(ticket), "stale");
  assert.equal(life.appliedRevision, 0);
});
test("a failed resource release does not strand earlier resources", async () => {
  const life = new RendererLifecycle();
  const released: string[] = [];
  life.trackResource({
    kind: "dom",
    id: "surface",
    release() {
      released.push("surface");
    },
  });
  life.trackResource({
    kind: "event",
    id: "listener",
    release() {
      throw Error("release");
    },
  });
  await life.dispose();
  assert.deepEqual(released, ["surface"]);
  assert.equal(life.diagnostics.at(-1)?.code, "RESOURCE_RELEASE_FAILED");
  assert.equal(life.resources.size, 0);
});
