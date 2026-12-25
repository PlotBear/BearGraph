import {
  type JsonObject,
  type GraphJsonV1,
  type JsonValue,
} from "./graph-json-v1/types.js";
import {
  type DiagramTheme,
  type DiagramColorSlot,
  diagramThemeAreaFill,
} from "./diagram-themes.js";
import { type MermaidFamilyId } from "./mermaid-families.js";

/** Product classification, independent of the N/C/D editing model. */
export const DIAGRAM_THEME_FAMILY_GROUPS: Readonly<
  Record<MermaidFamilyId, "A" | "B" | "C">
> = Object.freeze({
  pie: "A",
  quadrant: "A",
  xychart: "A",
  radar: "A",
  sankey: "A",
  treemap: "A",
  venn: "A",
  gantt: "A",
  cynefin: "A",
  flowchart: "B",
  sequence: "B",
  class: "B",
  state: "B",
  er: "B",
  requirement: "B",
  usecase: "B",
  zenuml: "B",
  block: "B",
  packet: "B",
  wardley: "B",
  treeview: "B",
  railroad: "B",
  swimlanes: "C",
  journey: "C",
  gitgraph: "C",
  c4: "C",
  mindmap: "C",
  timeline: "C",
  kanban: "C",
  architecture: "C",
  eventmodeling: "C",
  ishikawa: "C",
  agentflow: "C",
});

const record = (value: unknown): value is JsonObject =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** Author JSON wins recursively, including explicit null, false and empty values. */
function merge(defaults: JsonObject, author: JsonObject): JsonObject {
  const out: Record<string, JsonValue> = Object.fromEntries(
    Object.entries(defaults).map(([key, value]) => [key, copy(value)]),
  );
  for (const [key, value] of Object.entries(author))
    Object.defineProperty(out, key, {
      value:
        record(value) && record(out[key])
          ? merge(out[key] as JsonObject, value)
          : copy(value),
      enumerable: true,
      writable: true,
      configurable: true,
    });
  return out;
}

function copy(value: JsonValue): JsonValue {
  return Array.isArray(value)
    ? value.map((item) => copy(item))
    : record(value)
      ? merge({}, value)
      : value;
}

function shade(hex: string, amount: number): string {
  return (
    "#" +
    [1, 3, 5]
      .map((offset) =>
        Math.round(parseInt(hex.slice(offset, offset + 2), 16) * amount)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
      .toUpperCase() +
    hex.slice(7)
  );
}

/** The official colour scale has 12 slots. Extra slots are darker variants,
 * not a silent repeat of the first four categorical colours. */
function slots12(theme: DiagramTheme): readonly DiagramColorSlot[] {
  return [
    ...theme.colors,
    ...theme.colors
      .slice(0, 4)
      .map((slot) => ({
        ...slot,
        color: shade(slot.color, 0.72),
        fill: shade(slot.fill, 0.92),
        stroke: shade(slot.stroke, 0.72),
      })),
  ];
}

function stableIndex(id: string, length: number): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++)
    hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  return (hash >>> 0) % length;
}

/** Existing semantic-tree category identity, shared with the native projection. */
export function diagramThemeCategorySlot(
  theme: DiagramTheme,
  id: string,
): DiagramColorSlot {
  let hash = 0;
  for (const character of id)
    hash = (Math.imul(hash, 31) + character.codePointAt(0)!) >>> 0;
  return theme.colors[hash % theme.colors.length]!;
}

/** Paint defaults for our Flow renderers. Preserve the author's layout/look
 * and theme dialect: the native detail renderers do not use Mermaid's `base`.
 * This is a runtime value, never a replacement for canonical author config. */
export function flowchartThemePaintConfig(
  config: JsonObject | undefined,
  theme: DiagramTheme,
): JsonObject {
  const themeVariables = diagramThemeMermaidConfig(
    config,
    theme,
    "flowchart",
  ).themeVariables!;
  const author = config?.themeVariables;
  // Mermaid base derives its root text fill before product defaults are applied.
  if (
    config?.theme === "base" &&
    record(author) &&
    typeof author.primaryTextColor === "string" &&
    !Object.hasOwn(author, "textColor") &&
    record(themeVariables)
  ) {
    return {
      ...config,
      themeVariables: { ...themeVariables, textColor: author.primaryTextColor },
    };
  }
  return { ...config, themeVariables };
}

/** Build a fresh runtime config. Never writes accepted author config or origin
 * receipts. Variable names are read from the installed Mermaid 12.2.0 source:
 * chunk-DSNLSHJZ.mjs (theme-base), each family renderer/style module, and the
 * C4/Sankey config readers. A variable mapping alone is not visual certification. */
export function diagramThemeMermaidConfig(
  config: JsonObject | undefined,
  theme: DiagramTheme,
  family: MermaidFamilyId,
  graph?: GraphJsonV1,
): JsonObject {
  const p = theme.primary,
    n = theme.neutral,
    all = slots12(theme),
    mono = DIAGRAM_THEME_FAMILY_GROUPS[family] === "B";
  const slot = (index: number) => (mono ? p : all[index]!);
  const secondary = mono ? p : theme.colors[1]!,
    tertiary = mono ? p : theme.colors[2]!;
  const tv: Record<string, JsonValue> = {
    background: n.background,
    primaryColor: p.fill,
    primaryBorderColor: p.stroke,
    primaryTextColor: p.text,
    secondaryColor: secondary.fill,
    secondaryBorderColor: secondary.stroke,
    secondaryTextColor: secondary.text,
    tertiaryColor: tertiary.fill,
    tertiaryBorderColor: tertiary.stroke,
    tertiaryTextColor: tertiary.text,
    textColor: n.text,
    titleColor: n.text,
    lineColor: n.line,
    arrowheadColor: n.line,
    defaultLinkColor: n.line,
    mainBkg: p.fill,
    nodeBkg: p.fill,
    nodeBorder: p.stroke,
    nodeTextColor: p.text,
    clusterBkg: p.fill,
    clusterBorder: n.line,
    edgeLabelBackground: n.background,
    noteBkgColor: p.fill,
    noteBorderColor: p.stroke,
    noteTextColor: p.text,
    actorBkg: p.fill,
    actorBorder: p.stroke,
    actorTextColor: p.text,
    actorLineColor: n.line,
    signalColor: n.line,
    signalTextColor: n.text,
    labelBoxBkgColor: p.fill,
    labelBoxBorderColor: p.stroke,
    labelTextColor: n.text,
    loopTextColor: n.text,
    activationBkgColor: p.fill,
    activationBorderColor: p.stroke,
    sequenceNumberColor: n.background,
    classText: n.text,
    personBkg: p.fill,
    personBorder: p.stroke,
    stateBkg: p.fill,
    stateLabelColor: n.text,
    transitionColor: n.line,
    transitionLabelColor: n.text,
    compositeBackground: n.background,
    compositeTitleBackground: p.fill,
    altBackground: p.fill,
    rowOdd: n.background,
    rowEven: p.fill,
    requirementBackground: p.fill,
    requirementBorderColor: p.stroke,
    requirementTextColor: n.text,
    relationColor: n.line,
    relationLabelBackground: n.background,
    relationLabelColor: n.text,
    gridColor: n.grid,
    errorBkgColor: theme.semantic.danger,
    errorTextColor: n.background,
    THEME_COLOR_LIMIT: 12,
    bkgColorArray: Array.from({ length: 12 }, (_, i) => slot(i).fill),
    borderColorArray: Array.from({ length: 12 }, (_, i) => slot(i).stroke),
  };
  for (let i = 0; i < 12; i++) {
    const s = slot(i);
    tv["cScale" + i] = family === "radar" ? s.color : s.fill;
    tv["cScaleInv" + i] = s.stroke;
    tv["cScalePeer" + i] = s.fill;
    tv["cScaleLabel" + i] = s.text;
    tv["lineColor" + i] = s.stroke;
    if (i < 8) tv["fillType" + i] = s.fill;
  }
  if (theme.id === "paper" || theme.id === "lavender")
    Object.assign(tv, {
      nodeShadow: false,
      dropShadow: "none",
      useGradient: false,
    });
  // The product palette switches Mermaid to base (16px). Keep the imported
  // Flow/Agentflow size instead of silently resizing 14px labels on reimport.
  // The author config merged below still wins, including relative CSS units.
  if (
    (family === "flowchart" || family === "agentflow") &&
    graph?.metadata.diagramType === family
  ) {
    tv.fontSize = `${graph.theme.text.fontSizePt}pt`;
  }
  const defaults: Record<string, JsonValue> = {
    theme: "base",
    themeVariables: tv,
  };
  switch (family) {
    case "pie":
      for (let i = 0; i < 12; i++)
        tv["pie" + (i + 1)] = diagramThemeAreaFill(theme, all[i]!.color);
      Object.assign(tv, {
        pieTitleTextColor: n.text,
        pieLegendTextColor: n.text,
        pieSectionTextColor:
          (theme.fillOpacity ?? 1) < 0.65 ? n.text : n.background,
        pieStrokeColor: n.background,
        pieOuterStrokeColor: n.line,
      });
      break;
    case "quadrant":
      for (let i = 0; i < 4; i++) {
        tv["quadrant" + (i + 1) + "Fill"] = all[i]!.fill;
        tv["quadrant" + (i + 1) + "TextFill"] = n.text;
      }
      Object.assign(tv, {
        quadrantPointFill: p.color,
        quadrantPointTextFill: n.text,
        quadrantXAxisTextFill: n.text,
        quadrantYAxisTextFill: n.text,
        quadrantTitleFill: n.text,
        quadrantExternalBorderStrokeFill: n.line,
        quadrantInternalBorderStrokeFill: n.grid,
      });
      break;
    case "xychart":
      tv.xyChart = {
        backgroundColor: n.background,
        titleColor: n.text,
        dataLabelColor: n.text,
        legendTextColor: n.text,
        xAxisTitleColor: n.text,
        xAxisLabelColor: n.muted,
        xAxisTickColor: n.line,
        xAxisLineColor: n.line,
        yAxisTitleColor: n.text,
        yAxisLabelColor: n.muted,
        yAxisTickColor: n.line,
        yAxisLineColor: n.line,
        plotColorPalette: all.map((s) => s.color).join(","),
      };
      break;
    case "radar":
      tv.radar = { axisColor: n.line, graticuleColor: n.grid };
      break;
    case "venn":
      for (let i = 0; i < 8; i++) tv["venn" + (i + 1)] = theme.colors[i]!.color;
      Object.assign(tv, {
        vennTitleTextColor: n.text,
        vennSetTextColor: n.text,
      });
      break;
    case "cynefin":
      tv.cynefin = {
        complexBg: theme.colors[1]!.fill,
        complicatedBg: p.fill,
        chaoticBg: theme.colors[4]!.fill,
        clearBg: theme.colors[3]!.fill,
        confusionBg: theme.colors[2]!.fill,
        boundaryColor: n.line,
        cliffColor: theme.semantic.danger,
        arrowColor: n.line,
        textColor: n.text,
        labelColor: n.text,
      };
      break;
    case "gitgraph":
      for (let i = 0; i < 8; i++) {
        tv["git" + i] = theme.colors[i]!.color;
        tv["gitInv" + i] = n.background;
        tv["gitBranchLabel" + i] = n.background;
      }
      Object.assign(tv, {
        tagLabelColor: n.text,
        tagLabelBackground: p.fill,
        tagLabelBorder: p.stroke,
        commitLabelColor: n.text,
        commitLabelBackground: n.background,
      });
      break;
    case "packet":
      tv.packet = {
        startByteColor: n.muted,
        endByteColor: n.muted,
        labelColor: n.text,
        titleColor: n.text,
        blockStrokeColor: p.stroke,
        blockFillColor: p.fill,
      };
      break;
    case "wardley":
      tv.wardley = {
        backgroundColor: n.background,
        axisColor: n.line,
        axisTextColor: n.text,
        gridColor: n.grid,
        componentFill: p.fill,
        componentStroke: p.stroke,
        componentLabelColor: n.text,
        linkStroke: n.line,
        evolutionStroke: theme.semantic.warning,
        annotationStroke: n.line,
        annotationTextColor: n.text,
        annotationFill: n.background,
      };
      break;
    case "architecture":
      Object.assign(tv, {
        archEdgeColor: n.line,
        archEdgeArrowColor: n.line,
        archGroupBorderColor: p.stroke,
      });
      break;
    case "eventmodeling":
      for (const [role, index] of [
        ["Ui", 0],
        ["Processor", 2],
        ["ReadModel", 1],
        ["Command", 6],
        ["Event", 3],
      ] as const) {
        tv["em" + role + "Fill"] = theme.colors[index]!.fill;
        tv["em" + role + "Stroke"] = theme.colors[index]!.stroke;
      }
      Object.assign(tv, {
        emSwimlaneBackgroundOdd: p.fill,
        emSwimlaneBackgroundStroke: n.grid,
        emArrowhead: n.line,
        emRelationStroke: n.line,
      });
      break;
    case "journey":
      defaults.journey = {
        actorColours: theme.colors.map((s) => s.color),
        sectionFills: theme.colors.map((s) => s.fill),
        sectionColours: theme.colors.map((s) => s.text),
      };
      break;
    case "mindmap": {
      // Official roots read Git variables, not mainBkg/cScale0. Neo root
      // labels read cScaleLabel0; classic labels read gitBranchLabel0.
      const rootInk = (theme.fillOpacity ?? 1) < 0.65 ? p.text : n.background;
      Object.assign(tv, {
        git0: diagramThemeAreaFill(theme, p.color),
        gitBranchLabel0: rootInk,
        cScaleLabel0: rootInk,
      });
      // Explicit depth coloring is an authored alternative to branch identity.
      if (
        graph?.metadata.diagramType === "mindmap" &&
        !(record(config?.mindmap) && config.mindmap.colorBy === "depth")
      ) {
        const root =
          graph.components.find(
            (component) =>
              component.placement.parentId === null ||
              component.placement.parentId === undefined,
          ) ?? graph.components[0];
        const objects = Array.isArray(root?.data.objects)
          ? root.data.objects.filter(record)
          : [];
        const treeRoots = objects.filter((value) => value.type === "root");
        if (treeRoots.length === 1) {
          const order = (value: JsonObject) =>
            typeof value.order === "number" && Number.isFinite(value.order)
              ? value.order
              : 0;
          const branches = objects
            .filter(
              (value) =>
                ["branch", "leaf"].includes(String(value.type)) &&
                value.parentId === treeRoots[0]!.id,
            )
            .sort((left, right) => order(left) - order(right));
          // Mermaid 12.2 has eleven branch sections and reserves scale0 for
          // the root. Beyond eleven it repeats those sections by ordinal;
          // do not silently overwrite a first section with a later branch.
          branches.slice(0, 11).forEach((branch, index) => {
            if (typeof branch.id !== "string") return;
            const s = diagramThemeCategorySlot(theme, branch.id),
              i = index + 1;
            tv["cScale" + i] = s.fill;
            tv["cScaleInv" + i] = s.stroke;
            tv["cScalePeer" + i] = s.fill;
            tv["cScaleLabel" + i] = s.text;
            tv["lineColor" + i] = s.stroke;
          });
        }
      }
      break;
    }
    case "sankey": {
      // Official Sankey DB node identity is the emitted label, not canonical id.
      // Choose by canonical id so sorting/renaming does not reassign a category.
      if (graph?.metadata.diagramType === "sankey") {
        const colors: Record<string, JsonValue> = Object.create(null);
        for (const component of graph.components)
          if (Array.isArray(component.data.objects))
            for (const value of component.data.objects)
              if (
                record(value) &&
                ["source", "target", "shared-node"].includes(
                  String(value.type),
                ) &&
                typeof value.id === "string" &&
                typeof value.label === "string"
              )
                Object.defineProperty(colors, value.label, {
                  value: all[stableIndex(value.id, all.length)]!.color,
                  enumerable: true,
                });
        defaults.sankey = { nodeColors: colors, linkColor: "gradient" };
      }
      break;
    }
    case "gantt":
      Object.assign(tv, {
        sectionBkgColor: theme.colors[0]!.fill,
        sectionBkgColor2: theme.colors[2]!.fill,
        altSectionBkgColor: theme.colors[1]!.fill,
        taskBkgColor: p.fill,
        taskBorderColor: p.stroke,
        activeTaskBkgColor: p.fill,
        activeTaskBorderColor: p.color,
        doneTaskBkgColor: n.grid,
        doneTaskBorderColor: n.muted,
        critBkgColor: "#FAEDF0",
        critBorderColor: theme.semantic.danger,
        todayLineColor: theme.semantic.danger,
        taskTextColor: n.text,
        taskTextOutsideColor: n.text,
        taskTextLightColor: n.text,
        taskTextDarkColor: n.text,
      });
      break;
    case "c4": {
      const c4: Record<string, JsonValue> = {};
      for (const [role, index] of [
        ["person", 1],
        ["system", 0],
        ["container", 2],
        ["component", 3],
      ] as const)
        for (const suffix of role === "person" ? [""] : ["", "_db", "_queue"]) {
          c4[role + suffix + "_bg_color"] = diagramThemeAreaFill(
            theme,
            theme.colors[index]!.color,
          );
          c4[role + suffix + "_border_color"] = theme.colors[index]!.stroke;
          c4["external_" + role + suffix + "_bg_color"] = diagramThemeAreaFill(
            theme,
            n.muted,
          );
          c4["external_" + role + suffix + "_border_color"] = n.line;
        }
      defaults.c4 = c4;
      break;
    }
    case "railroad":
      // Mermaid reads secondBkg before secondaryColor for terminal symbols.
      tv.secondBkg = p.fill;
      break;
    // These official families consume the common structural/scale variables.
    case "flowchart":
    case "swimlanes":
    case "sequence":
    case "class":
    case "state":
    case "er":
    case "requirement":
    case "usecase":
    case "timeline":
    case "zenuml":
    case "block":
    case "kanban":
    case "treemap":
    case "ishikawa":
    case "treeview":
    case "agentflow":
      break;
    default: {
      const exhaustive: never = family;
      throw Error("UNKNOWN_DIAGRAM_THEME_FAMILY:" + String(exhaustive));
    }
  }
  const merged = merge(defaults, config ?? {});
  if (family !== "gantt") return merged;
  // Official Gantt uses sectionN and taskN, with distinct activeN/doneN/critN
  // classes. Scoped themeCSS extends its four built-in style slots to eight;
  // normal task selectors never match the status classes. Author CSS is last.
  const authoredVariables = record(config?.themeVariables)
    ? config.themeVariables
    : {};
  // Preserve explicitly malformed author values rather than silently repairing
  // accepted config here; validation remains the parser's responsibility.
  if (
    !record(merged.themeVariables) ||
    (merged.gantt !== undefined && !record(merged.gantt))
  )
    return merged;
  const effectiveVariables = merged.themeVariables;
  const gantt = record(merged.gantt) ? merged.gantt : {};
  const count =
    typeof gantt.numberSectionStyles === "number" &&
    Number.isSafeInteger(gantt.numberSectionStyles) &&
    gantt.numberSectionStyles > 0
      ? Math.min(gantt.numberSectionStyles, 12)
      : 8;
  if (config?.themeCSS === null)
    return { ...merged, gantt: merge({ numberSectionStyles: 8 }, gantt) };
  const css: string[] = [];
  const authorColor = (key: string, fallback: string) =>
    Object.hasOwn(authoredVariables, key)
      ? String(authoredVariables[key])
      : fallback;
  for (let i = 0; i < count; i++) {
    const s = all[i]!;
    const sectionKey =
      i === 0
        ? "sectionBkgColor"
        : i === 2
          ? "sectionBkgColor2"
          : "altSectionBkgColor";
    css.push(
      ".section" + i + "{fill:" + authorColor(sectionKey, s.fill) + ";}",
    );
    css.push(
      ".task" +
        i +
        "{fill:" +
        authorColor("taskBkgColor", s.fill) +
        ";stroke:" +
        authorColor("taskBorderColor", s.stroke) +
        ";}",
    );
    css.push(
      ".sectionTitle" +
        i +
        "{fill:" +
        String(effectiveVariables.titleColor) +
        ";}",
    );
    css.push(
      ".taskText" +
        i +
        "{fill:" +
        String(effectiveVariables.taskTextColor) +
        ";}",
    );
    css.push(
      ".taskTextOutside" +
        i +
        "{fill:" +
        String(effectiveVariables.taskTextOutsideColor) +
        ";}",
    );
    if (i >= 4) {
      css.push(
        ".active" +
          i +
          "{fill:" +
          String(effectiveVariables.activeTaskBkgColor) +
          ";stroke:" +
          String(effectiveVariables.activeTaskBorderColor) +
          ";}",
      );
      css.push(
        ".done" +
          i +
          "{fill:" +
          String(effectiveVariables.doneTaskBkgColor) +
          ";stroke:" +
          String(effectiveVariables.doneTaskBorderColor) +
          ";}",
      );
      css.push(
        ".crit" +
          i +
          "{fill:" +
          String(effectiveVariables.critBkgColor) +
          ";stroke:" +
          String(effectiveVariables.critBorderColor) +
          ";}",
      );
      css.push(
        ".activeCrit" +
          i +
          "{fill:" +
          String(effectiveVariables.activeTaskBkgColor) +
          ";stroke:" +
          String(effectiveVariables.critBorderColor) +
          ";}",
      );
      css.push(
        ".doneCrit" +
          i +
          "{fill:" +
          String(effectiveVariables.doneTaskBkgColor) +
          ";stroke:" +
          String(effectiveVariables.critBorderColor) +
          ";}",
      );
      css.push(
        ".activeText" +
          i +
          ",.doneText" +
          i +
          ",.activeCritText" +
          i +
          ",.doneCritText" +
          i +
          "{fill:" +
          String(effectiveVariables.taskTextDarkColor) +
          " !important;}",
      );
      css.push(
        ".doneText" +
          i +
          ".taskTextOutsideLeft,.doneText" +
          i +
          ".taskTextOutsideRight,.doneCritText" +
          i +
          ".taskTextOutsideLeft,.doneCritText" +
          i +
          ".taskTextOutsideRight{fill:" +
          String(effectiveVariables.taskTextOutsideColor) +
          " !important;}",
      );
    }
  }
  return {
    ...merged,
    gantt: merge({ numberSectionStyles: 8 }, gantt),
    themeCSS:
      css.join("\n") +
      (typeof config?.themeCSS === "string" ? "\n" + config.themeCSS : ""),
  };
}
