import assert from "node:assert/strict";
import { test } from "vitest";
import {
  DIAGRAM_THEMES,
  DEFAULT_DIAGRAM_THEME_ID,
  DEFAULT_DIAGRAM_THEME,
  getDiagramTheme,
  resolveDiagramTheme,
} from "../../src/core/domain/diagram-themes.js";
import {
  DIAGRAM_THEME_FAMILY_GROUPS,
  diagramThemeCategorySlot,
  diagramThemeMermaidConfig,
} from "../../src/core/domain/diagram-theme-config.js";
import { MERMAID_FAMILY_IDS } from "../../src/core/domain/mermaid-families.js";
import type {
  GraphJsonV1,
  JsonObject,
} from "../../src/core/domain/graph-json-v1/types.js";

const object = (value: unknown): JsonObject => {
  assert.ok(value && typeof value === "object" && !Array.isArray(value));
  return value as JsonObject;
};
const variables = (value: JsonObject) => object(value.themeVariables);
function luminance(hex: string): number {
  return [1, 3, 5]
    .map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
    .map((value) =>
      value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
    )
    .reduce(
      (sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index]!,
      0,
    );
}
function contrast(a: string, b: string): number {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0]! + 0.05) / (values[1]! + 0.05);
}

test("immutable product themes retain eight distinct categories and primary identity", () => {
  assert.equal(DEFAULT_DIAGRAM_THEME_ID, "paper");
  assert.deepEqual(
    DIAGRAM_THEMES.map((theme) => theme.id),
    [
      "paper",
      "lavender",
      "ocean",
      "forest",
      "plum",
      "clay",
      "graphite",
      "macaron",
      "cartoon",
    ],
  );
  assert.ok(Object.isFrozen(DIAGRAM_THEMES));
  for (const theme of DIAGRAM_THEMES) {
    assert.equal(getDiagramTheme(theme.id), theme);
    assert.equal(theme.primary, theme.colors[0]);
    assert.equal(theme.colors.length, 8);
    assert.equal(new Set(theme.colors.map((slot) => slot.color)).size, 8);
    assert.equal(new Set(theme.colors.map((slot) => slot.fill)).size, 8);
    assert.ok(
      Object.isFrozen(theme) &&
        Object.isFrozen(theme.colors) &&
        Object.isFrozen(theme.neutral) &&
        Object.isFrozen(theme.semantic),
    );
    assert.equal(theme.neutral.background, "#FFFFFF");
    assert.ok(
      contrast(theme.neutral.line, theme.neutral.background) >= 4.5,
      theme.id + " connector contrast",
    );
    assert.ok(
      contrast(theme.neutral.line, theme.primary.fill) >= 4.5,
      theme.id + " connector on node fill contrast",
    );
    assert.ok(
      contrast(theme.neutral.muted, theme.neutral.background) >= 4.5,
      theme.id + " secondary text contrast",
    );
    for (const slot of theme.colors) {
      assert.ok(Object.isFrozen(slot));
      assert.ok(
        contrast(slot.stroke, slot.fill) >= 3,
        `${theme.id} outline contrast ${slot.stroke}`,
      );
      assert.ok(
        contrast(slot.text, slot.fill) >= 4.5,
        theme.id + " light fill text contrast",
      );
      assert.ok(
        contrast("#FFFFFF", slot.color) >= 4.5,
        theme.id + " solid fill text contrast " + slot.color,
      );
    }
  }
  for (const id of [undefined, null, 1, {}, "", "unknown", "Ocean"])
    assert.equal(getDiagramTheme(id), undefined);
});

test("missing, unknown and future references resolve to the same default without changing the reference", () => {
  for (const ref of [
    undefined,
    null,
    { id: "future-palette/42", version: 1 },
    { id: "forest", version: 2 },
  ]) {
    const before = JSON.stringify(ref);
    assert.equal(resolveDiagramTheme(ref), DEFAULT_DIAGRAM_THEME);
    assert.equal(JSON.stringify(ref), before);
  }
  assert.equal(DEFAULT_DIAGRAM_THEME.id, "paper");
  for (const theme of DIAGRAM_THEMES)
    assert.equal(resolveDiagramTheme({ id: theme.id, version: 1 }), theme);
});

test("document strength adjusts theme area fills without mutating the catalog or fading other paint", () => {
  const ref = { id: "paper", version: 1, fillOpacity: 0.4 };
  const theme = resolveDiagramTheme(ref);
  const flow = variables(
    diagramThemeMermaidConfig(undefined, theme, "flowchart"),
  );
  assert.equal(flow.mainBkg, "#FFFFFF66");
  assert.equal(flow.nodeBorder, DEFAULT_DIAGRAM_THEME.primary.stroke);
  assert.equal(flow.nodeTextColor, DEFAULT_DIAGRAM_THEME.primary.text);
  assert.equal(flow.lineColor, DEFAULT_DIAGRAM_THEME.neutral.line);
  assert.equal(flow.background, DEFAULT_DIAGRAM_THEME.neutral.background);
  assert.equal(DEFAULT_DIAGRAM_THEME.primary.fill, "#FFFFFF");
  const pie = variables(diagramThemeMermaidConfig(undefined, theme, "pie"));
  assert.equal(pie.pie1, "#59595966");
  assert.equal(pie.pieOuterStrokeColor, DEFAULT_DIAGRAM_THEME.neutral.line);
  assert.equal(
    resolveDiagramTheme({ ...ref, fillOpacity: 0 }).primary.fill,
    "#FFFFFF00",
  );
  assert.equal(
    resolveDiagramTheme({ ...ref, fillOpacity: 1 }),
    DEFAULT_DIAGRAM_THEME,
  );
  assert.equal(
    variables(
      diagramThemeMermaidConfig(
        { themeVariables: { mainBkg: "#123456" } },
        theme,
        "flowchart",
      ),
    ).mainBkg,
    "#123456",
  );
});

test("default Paper Gantt preserves explicit null author theme CSS", () => {
  const theme = resolveDiagramTheme();
  assert.match(
    String(diagramThemeMermaidConfig(undefined, theme, "gantt").themeCSS),
    /\.section0\{/,
  );
  assert.equal(
    diagramThemeMermaidConfig({ themeCSS: null }, theme, "gantt").themeCSS,
    null,
  );
});

test("all 33 official families have exactly one product colour classification", () => {
  assert.deepEqual(
    Object.keys(DIAGRAM_THEME_FAMILY_GROUPS).sort(),
    [...MERMAID_FAMILY_IDS].sort(),
  );
  assert.deepEqual(
    ["A", "B", "C"].map(
      (group) =>
        Object.values(DIAGRAM_THEME_FAMILY_GROUPS).filter(
          (value) => value === group,
        ).length,
    ),
    [9, 13, 11],
  );
});

test("all themes map all 33 families without mutating inputs or selecting fonts", () => {
  for (const theme of DIAGRAM_THEMES)
    for (const family of MERMAID_FAMILY_IDS) {
      const author = Object.freeze({
        custom: Object.freeze({ retained: true }),
        themeVariables: Object.freeze({
          fontFamily: "system-ui",
          custom: false,
        }),
      });
      const before = JSON.stringify(author);
      const config = diagramThemeMermaidConfig(author, theme, family);
      assert.equal(config.theme, "base");
      assert.equal(variables(config).primaryColor, theme.primary.fill);
      assert.equal(variables(config).fontFamily, "system-ui");
      assert.equal(variables(config).custom, false);
      assert.deepEqual(config.custom, { retained: true });
      assert.notEqual(config.custom, author.custom);
      assert.equal(JSON.stringify(author), before);
      assert.equal(
        variables(diagramThemeMermaidConfig(undefined, theme, family))
          .fontFamily,
        undefined,
      );
      if (DIAGRAM_THEME_FAMILY_GROUPS[family] === "B")
        for (let index = 0; index < 12; index++) {
          assert.equal(variables(config)["cScale" + index], theme.primary.fill);
          assert.equal(
            variables(config)["cScaleInv" + index],
            theme.primary.stroke,
          );
          assert.equal(
            variables(config)["cScalePeer" + index],
            theme.primary.fill,
          );
        }
    }
});

test("author config recursively wins, including nested official variables, null and empty values", () => {
  const theme = DIAGRAM_THEMES[0]!;
  const author: JsonObject = {
    theme: "neutral",
    fontFamily: "sans-serif",
    themeVariables: {
      xyChart: { plotColorPalette: "#123456", xAxisTitleColor: "" },
      primaryColor: null,
      custom: false,
    },
    xychart: { showLegend: false },
    extra: [],
  };
  const before = JSON.stringify(author);
  const result = diagramThemeMermaidConfig(author, theme, "xychart");
  assert.equal(result.theme, "neutral");
  assert.equal(result.fontFamily, "sans-serif");
  assert.equal(variables(result).primaryColor, null);
  assert.equal(variables(result).custom, false);
  assert.equal(object(variables(result).xyChart).plotColorPalette, "#123456");
  assert.equal(object(variables(result).xyChart).xAxisTitleColor, "");
  assert.equal(
    object(variables(result).xyChart).yAxisTitleColor,
    theme.neutral.text,
  );
  assert.equal(object(result.xychart).showLegend, false);
  assert.deepEqual(result.extra, []);
  assert.equal(JSON.stringify(author), before);
});

test("twelve official data slots remain distinct and radar uses solid stroke colours", () => {
  for (const theme of DIAGRAM_THEMES) {
    const pie = variables(diagramThemeMermaidConfig(undefined, theme, "pie"));
    assert.equal(
      new Set(
        Array.from({ length: 12 }, (_, index) => pie["pie" + (index + 1)]),
      ).size,
      12,
    );
    assert.equal(pie.pieSectionTextColor, "#FFFFFF");
    const treemap = variables(
      diagramThemeMermaidConfig(undefined, theme, "treemap"),
    );
    assert.equal(
      new Set(
        Array.from({ length: 12 }, (_, index) => treemap["cScale" + index]),
      ).size,
      12,
    );
    const radar = variables(
      diagramThemeMermaidConfig(undefined, theme, "radar"),
    );
    assert.equal(radar.cScale0, theme.primary.color);
    assert.equal(
      new Set(Array.from({ length: 12 }, (_, index) => radar["cScale" + index]))
        .size,
      12,
    );
    assert.equal(object(radar.radar).graticuleColor, theme.neutral.grid);
  }
});

test("official family specific APIs cover semantic colours without changing brand icons", () => {
  const theme = DIAGRAM_THEMES[0]!,
    config = (family: (typeof MERMAID_FAMILY_IDS)[number]) =>
      diagramThemeMermaidConfig(undefined, theme, family);
  const quadrant = variables(config("quadrant"));
  assert.equal(quadrant.quadrant2Fill, theme.colors[1]!.fill);
  assert.equal(
    object(variables(config("xychart")).xyChart)
      .plotColorPalette?.toString()
      .split(",").length,
    12,
  );
  assert.equal(variables(config("venn")).venn8, theme.colors[7]!.color);
  assert.equal(
    object(variables(config("cynefin")).cynefin).cliffColor,
    theme.semantic.danger,
  );
  assert.equal(variables(config("gitgraph")).gitInv0, "#FFFFFF");
  assert.equal(variables(config("gitgraph")).gitBranchLabel0, "#FFFFFF");
  assert.equal(
    object(variables(config("packet")).packet).blockFillColor,
    theme.primary.fill,
  );
  assert.equal(
    object(variables(config("wardley")).wardley).axisColor,
    theme.neutral.line,
  );
  assert.equal(
    variables(config("eventmodeling")).emCommandFill,
    theme.colors[6]!.fill,
  );
  assert.equal(
    variables(config("architecture")).archEdgeColor,
    theme.neutral.line,
  );
  assert.equal(variables(config("architecture")).iconColor, undefined);
  assert.deepEqual(
    object(config("journey").journey).actorColours,
    theme.colors.map((slot) => slot.color),
  );
});

function sankey(): GraphJsonV1 {
  return {
    format: "beargraph",
    schemaVersion: 1,
    id: "theme-sankey",
    page: { width: 800, height: 600 },
    metadata: { diagramType: "sankey" },
    libraries: {},
    theme: { tokens: {}, text: { fontSizePt: 12 } },
    components: [
      {
        id: "root",
        kind: "mermaid.sankey",
        semanticFamily: "sankey",
        semanticKind: "sankey",
        version: 1,
        libraryRef: "core",
        placement: { parentId: null, order: 0, mode: "free" },
        bounds: { x: 0, y: 0, width: 800, height: 600 },
        data: {
          objects: [
            { id: "a", type: "source", label: "Solar" },
            { id: "b", type: "target", label: "Grid" },
            {
              id: "edge",
              type: "value",
              sourceId: "a",
              targetId: "b",
              value: 1,
            },
          ],
        },
        layout: {},
        style: {},
        ports: [],
      },
    ],
    connections: [],
    assets: [],
  };
}

test("Sankey maps real emitted labels using stable canonical identities and respects author maps", () => {
  const theme = DIAGRAM_THEMES[0]!,
    graph = sankey(),
    before = JSON.stringify(graph);
  const original = object(
    object(diagramThemeMermaidConfig(undefined, theme, "sankey", graph).sankey)
      .nodeColors,
  );
  assert.deepEqual(Object.keys(original).sort(), ["Grid", "Solar"]);
  const renamed = structuredClone(graph);
  const rows = renamed.components[0]!.data.objects as JsonObject[];
  rows.reverse();
  Object.assign(
    rows.find((row) => row.id === "a")!,
    { label: "Renamed" },
  );
  const next = object(
    object(
      diagramThemeMermaidConfig(undefined, theme, "sankey", renamed).sankey,
    ).nodeColors,
  );
  assert.equal(next.Renamed, original.Solar);
  assert.equal(next.Grid, original.Grid);
  const overridden = object(
    diagramThemeMermaidConfig(
      { sankey: { nodeColors: { Solar: "#123456" }, linkColor: "source" } },
      theme,
      "sankey",
      graph,
    ).sankey,
  );
  assert.equal(object(overridden.nodeColors).Solar, "#123456");
  assert.equal(object(overridden.nodeColors).Grid, original.Grid);
  assert.equal(overridden.linkColor, "source");
  assert.equal(
    diagramThemeMermaidConfig(undefined, theme, "sankey").sankey,
    undefined,
  );
  assert.equal(JSON.stringify(graph), before);
});

test("C4 maps actual role config keys with external neutral colours and author priority", () => {
  const theme = DIAGRAM_THEMES[0]!;
  const c4 = object(
    diagramThemeMermaidConfig(
      { c4: { person_bg_color: "#123456" } },
      theme,
      "c4",
    ).c4,
  );
  assert.equal(c4.person_bg_color, "#123456");
  assert.equal(c4.system_bg_color, theme.primary.color);
  assert.equal(c4.container_db_bg_color, theme.colors[2]!.color);
  assert.equal(c4.component_queue_border_color, theme.colors[3]!.stroke);
  assert.equal(c4.external_system_db_bg_color, theme.neutral.muted);
  assert.equal(c4.external_component_queue_border_color, theme.neutral.line);
});

test("Gantt extends eight real category classes while retaining status and author colours", () => {
  const theme = DIAGRAM_THEMES[0]!;
  const mapped = diagramThemeMermaidConfig(undefined, theme, "gantt"),
    css = String(mapped.themeCSS);
  assert.equal(object(mapped.gantt).numberSectionStyles, 8);
  for (let index = 0; index < 8; index++)
    assert.ok(
      css.includes(".task" + index + "{fill:" + theme.colors[index]!.fill),
    );
  assert.ok(css.includes(".active7{fill:" + theme.primary.fill));
  assert.ok(css.includes(".done7{fill:" + theme.neutral.grid));
  assert.ok(
    css.includes(".crit7{fill:#FAEDF0;stroke:" + theme.semantic.danger),
  );
  assert.ok(
    contrast(
      String(variables(mapped).critBkgColor),
      String(variables(mapped).taskTextColor),
    ) >= 4.5,
  );
  const author: JsonObject = {
    gantt: { numberSectionStyles: 6 },
    themeVariables: {
      taskBkgColor: "#ABCDEF",
      titleColor: "#123456",
      taskTextColor: "#234567",
      taskTextOutsideColor: "#345678",
      activeTaskBkgColor: "#FEDCBA",
    },
    themeCSS: ".task5{fill:pink;}",
  };
  const result = diagramThemeMermaidConfig(author, theme, "gantt"),
    authoredCss = String(result.themeCSS);
  assert.equal(object(result.gantt).numberSectionStyles, 6);
  assert.ok(!authoredCss.includes(".task6{"));
  assert.ok(authoredCss.includes(".task5{fill:#ABCDEF;"));
  assert.ok(authoredCss.includes(".sectionTitle5{fill:#123456;}"));
  assert.ok(authoredCss.includes(".taskText5{fill:#234567;}"));
  assert.ok(authoredCss.includes(".taskTextOutside5{fill:#345678;}"));
  assert.ok(authoredCss.includes(".active5{fill:#FEDCBA;"));
  assert.ok(authoredCss.endsWith(String(author.themeCSS)));
});

function mindmap(branchCount = 3): GraphJsonV1 {
  const graph = sankey(),
    component = graph.components[0]!;
  return {
    ...graph,
    metadata: { diagramType: "mindmap" },
    components: [
      {
        ...component,
        kind: "mermaid.mindmap",
        data: {
          objects: [
            { id: "root", type: "root", label: "Plan", order: 0 },
            ...Array.from({ length: branchCount }, (_, index) => ({
              id: "branch-" + index,
              type: "branch",
              parentId: "root",
              label: "Branch " + index,
              order: index,
            })),
            {
              id: "leaf",
              type: "leaf",
              parentId: "branch-0",
              label: "Leaf",
              order: 0,
            },
          ],
        },
      },
    ],
  };
}

test("Mindmap native root uses primary solid and branch scale follows stable IDs through reorder", () => {
  for (const theme of DIAGRAM_THEMES) {
    const graph = mindmap(),
      before = JSON.stringify(graph),
      first = variables(
        diagramThemeMermaidConfig(undefined, theme, "mindmap", graph),
      );
    assert.equal(first.git0, theme.primary.color);
    assert.equal(first.gitBranchLabel0, "#FFFFFF");
    assert.equal(first.cScaleLabel0, "#FFFFFF");
    for (let index = 0; index < 3; index++) {
      const slot = diagramThemeCategorySlot(theme, "branch-" + index);
      assert.equal(first["cScale" + (index + 1)], slot.fill);
      assert.equal(first["cScaleInv" + (index + 1)], slot.stroke);
      assert.equal(first["cScaleLabel" + (index + 1)], slot.text);
    }
    const moved = {
      ...graph,
      components: graph.components.map((component) => ({
        ...component,
        data: {
          ...component.data,
          objects: (component.data.objects as JsonObject[])
            .map((row) =>
              row.type === "branch"
                ? { ...row, order: 2 - Number(row.order) }
                : row,
            )
            .reverse(),
        },
      })),
    };
    const next = variables(
      diagramThemeMermaidConfig(undefined, theme, "mindmap", moved),
    );
    assert.equal(next.cScale1, first.cScale3);
    assert.equal(next.cScale3, first.cScale1);
    assert.equal(next.cScale2, first.cScale2);
    assert.equal(JSON.stringify(graph), before);
  }
});

test("Mindmap respects authored root/scale colors and official eleven-section boundary", () => {
  const theme = DIAGRAM_THEMES[0]!,
    graph = mindmap(13);
  const mapped = variables(
    diagramThemeMermaidConfig(undefined, theme, "mindmap", graph),
  );
  assert.equal(
    mapped.cScale1,
    diagramThemeCategorySlot(theme, "branch-0").fill,
  );
  assert.equal(
    mapped.cScale11,
    diagramThemeCategorySlot(theme, "branch-10").fill,
  );
  assert.equal(mapped.cScale12, undefined);
  const overridden = variables(
    diagramThemeMermaidConfig(
      {
        themeVariables: {
          git0: "#123456",
          gitBranchLabel0: "#234567",
          cScaleLabel0: "#345678",
          cScale1: "#456789",
        },
      },
      theme,
      "mindmap",
      graph,
    ),
  );
  assert.equal(overridden.git0, "#123456");
  assert.equal(overridden.gitBranchLabel0, "#234567");
  assert.equal(overridden.cScaleLabel0, "#345678");
  assert.equal(overridden.cScale1, "#456789");
  const depth = diagramThemeMermaidConfig(
    { mindmap: { colorBy: "depth" } },
    theme,
    "mindmap",
    graph,
  );
  assert.equal(object(depth.mindmap).colorBy, "depth");
  assert.equal(variables(depth).cScale1, theme.colors[1]!.fill);
});

test("Paper and Lavender keep pale node paint separate from readable category and connector colours", () => {
  const paper = getDiagramTheme("paper")!,
    lavender = getDiagramTheme("lavender")!;
  assert.equal(paper.primary.fill, "#FFFFFF");
  assert.equal(paper.primary.stroke, "#909090");
  assert.equal(lavender.primary.fill, "#F7F5FA");
  assert.equal(lavender.primary.stroke, "#84749C");
  for (const theme of [paper, lavender]) {
    const paint = variables(
      diagramThemeMermaidConfig(undefined, theme, "flowchart"),
    );
    assert.equal(paint.nodeShadow, false);
    assert.equal(paint.dropShadow, "none");
    assert.equal(
      variables(
        diagramThemeMermaidConfig(
          { themeVariables: { nodeShadow: true } },
          theme,
          "flowchart",
        ),
      ).nodeShadow,
      true,
    );
  }
  assert.equal(
    resolveDiagramTheme({ id: "ocean", version: 1 }).id,
    "ocean",
    "saved explicit palette remains selectable",
  );
});
