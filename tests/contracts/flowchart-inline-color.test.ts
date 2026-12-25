import assert from "node:assert/strict";
import { test } from "vitest";
import { isFlowchartInlineColorEdit } from "../../src/core/domain/graph-json-v1/flowchart-styles.js";
import { copyFieldProvenance } from "../../src/core/domain/graph-json-v1/field-provenance.js";
import type { FlowchartStylesV1 } from "../../src/core/domain/graph-json-v1/types.js";

const table: FlowchartStylesV1 = {
  version: 1,
  classes: [
    { name: "unused", paint: { fill: "#123456" } },
    {
      name: "used",
      paint: { strokeWidth: 1.125, fillOpacity: 0, strokeDasharray: [5, 3] },
    },
  ],
  nodes: [
    {
      componentId: "one",
      classes: ["used", "used"],
      inline: { fill: "none", strokeWidth: 0, strokeDasharray: [] },
    },
    { componentId: "two", classes: [], inline: {} },
  ],
};

test("the narrow table relation allows only inline ordinary colors and retains all source structure", () => {
  assert.equal(isFlowchartInlineColorEdit(table, table), true);
  const colors = {
    ...table,
    nodes: table.nodes.map((node) => ({
      ...node,
      inline: {
        ...node.inline,
        fill: "#abcdef",
        stroke: "#334455",
        textColor: "transparent",
      },
    })),
  };
  assert.equal(isFlowchartInlineColorEdit(table, colors), true);
  assert.equal(isFlowchartInlineColorEdit(colors, table), true);
});

test("table absence, class definitions, membership and declaration order stay protected", () => {
  for (const changed of [
    undefined,
    { ...table, version: 2 },
    { ...table, classes: [...table.classes].reverse() },
    { ...table, nodes: [...table.nodes].reverse() },
    { ...table, nodes: table.nodes.slice(1) },
    {
      ...table,
      classes: table.classes.map((entry) => ({
        ...entry,
        name: entry.name + "new",
      })),
    },
    { ...table, nodes: table.nodes.map((node) => ({ ...node, classes: [] })) },
    {
      ...table,
      nodes: table.nodes.map((node) => ({
        ...node,
        inline: { ...node.inline, strokeWidth: 99 },
      })),
    },
  ])
    assert.equal(isFlowchartInlineColorEdit(table, changed), false);
  assert.equal(isFlowchartInlineColorEdit(undefined, undefined), false);
});

test("invalid/unreviewed paint values cannot pass the ordinary table shape check", () => {
  for (const inline of [
    { fill: 123 },
    { strokeWidth: Infinity },
    { strokeDasharray: [-1] },
    { strokeOpacity: 2 },
    { fontFamily: "hidden" },
    { color: "#abcdef" },
  ]) {
    assert.equal(
      isFlowchartInlineColorEdit(table, {
        ...table,
        nodes: table.nodes.map((node) => ({ ...node, inline })),
      }),
      false,
    );
  }
});

test("provenance permits only the exact table root and retains font identity exclusions", () => {
  const entry = {
    category: "native-presentation",
    source: "native",
    observed: { present: true, value: table },
  };
  assert.ok(
    copyFieldProvenance({
      version: 1,
      entries: [
        {
          ...entry,
          target: { scope: "document", path: ["metadata", "flowchartStyles"] },
        },
      ],
    }),
  );
  for (const path of [
    ["metadata", "flowchartStyles", "nodes"],
    ["metadata", "flowchartStyles", "classes", "0"],
    ["metadata", "otherStyles"],
  ]) {
    assert.throws(() =>
      copyFieldProvenance({
        version: 1,
        entries: [{ ...entry, target: { scope: "document", path } }],
      }),
    );
  }
  assert.throws(() =>
    copyFieldProvenance({
      version: 1,
      entries: [
        {
          ...entry,
          observed: { present: true, value: { fontFamily: "runtime" } },
          target: { scope: "document", path: ["metadata", "flowchartStyles"] },
        },
      ],
    }),
  );
});

test("only typed author typography is permitted in the exact Flow table provenance value", () => {
  const authored = {
    ...table,
    classes: table.classes.map((entry) => ({
      ...entry,
      typography: { fontFamily: "Arial", fontSizePt: 21, fontWeight: 600 },
    })),
    nodes: table.nodes.map((entry) => ({
      ...entry,
      inlineTypography: { fontSizePt: 28, fontStyle: "italic" },
    })),
  };
  const envelope = (value: unknown) => ({
    version: 1,
    entries: [
      {
        category: "native-presentation",
        source: "native",
        observed: { present: true, value },
        target: { scope: "document", path: ["metadata", "flowchartStyles"] },
      },
    ],
  });
  assert.ok(copyFieldProvenance(envelope(authored)));
  for (const invalid of [
    { ...authored, fontMetrics: {} },
    {
      ...authored,
      classes: authored.classes.map((entry) => ({
        ...entry,
        typography: { fontFamily: "Arial", fontMetrics: {} },
      })),
    },
    {
      ...authored,
      nodes: authored.nodes.map((entry) => ({
        ...entry,
        inline: { ...entry.inline, fontFamily: "Arial" },
      })),
    },
    {
      ...authored,
      nodes: authored.nodes.map((entry) => ({
        ...entry,
        inlineTypography: { fontSizePt: -1 },
      })),
    },
    {
      ...authored,
      nodes: authored.nodes.map((entry) => ({
        ...entry,
        inlineTypography: { fontSizePx: 16 },
      })),
    },
  ])
    assert.throws(() => copyFieldProvenance(envelope(invalid)));
});
