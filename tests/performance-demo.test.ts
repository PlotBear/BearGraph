import { expect, test } from "vitest";
import { alpineGlow } from "../demo/alpine-glow";
import { GraphValidator } from "../src";

test("performance scene uses 11,520 distinct native components", () => {
  const graph = alpineGlow();
  expect(graph.geometry?.scene).toBeUndefined();
  expect(graph.assets).toHaveLength(0);
  expect(graph.components).toHaveLength(11520);
  expect(new Set(graph.components.map(({ bounds }) => bounds.x + ":" + bounds.y)).size).toBe(11520);
  expect(GraphValidator.validate(graph).issues.slice(0, 2)).toEqual([]);
});
