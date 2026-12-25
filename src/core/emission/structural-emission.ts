import {
  type StructuralNativeFamily,
  assertStructuralNativeContent,
  type StructuralNativeObject,
  CYNEFIN_DOMAIN_NAMES,
} from "../domain/structural-native-content.js";
import { type GraphJsonV1 } from "../domain/graph-json-v1/types.js";
import { type MermaidIdentityCollector } from "./emission-identity.js";

export interface StructuralIdentityLocator {
  readonly kind: "structural-slot";
  readonly family: StructuralNativeFamily;
  readonly collection:
    | "tree"
    | "nodes"
    | "links"
    | "trends"
    | "notes"
    | "pipelines"
    | "domains"
    | "items"
    | "transitions"
    | "size"
    | "axes"
    | "annotationsBox"
    | "annotations"
    | "accelerators"
    | "deaccelerators";
  readonly index: number;
  readonly nativeId?: string;
  readonly path?: readonly number[];
}

const fail = (code: string): never => {
  throw new TypeError("STRUCTURAL_EMISSION_" + code);
};

const plain = (value: unknown): string => {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value !== value.trim() ||
    /[\r\n<>`#%\u0000-\u001f]|&\w+;/.test(value)
  )
    return fail("PLAIN_TEXT_UNREPRESENTABLE");
  return value;
};

const quoted = (value: unknown): string =>
  '"' + plain(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';

// Langium STRING decodes backslash escapes, not Mermaid HTML entities.
function wardleyString(text: unknown): string {
  if (
    typeof text !== "string" ||
    !text.trim() ||
    text !== text.trim() ||
    /[<>`\x01-\x07\x0e-\x1f]|&\w+;/.test(text)
  )
    return fail("WARDLEY_STRING_UNREPRESENTABLE");
  // Protect author text from Mermaid's global directive/entity preprocessing.
  // Langium's default escape cases restore %, ;, l and a literally.
  const escapes: Record<string, string> = {
    "\\": "\\\\",
    '"': '\\"',
    "\b": "\\b",
    "\f": "\\f",
    "\n": "\\n",
    "\r": "\\r",
    "\t": "\\t",
    "\v": "\\v",
    "\0": "\\0",
    "%": "\\%",
    ";": "\\;",
  };
  const escaped = text.replace(
    /[\\"\b\f\n\r\t\v\0%;]/g,
    (char) => escapes[char]!,
  );
  return (
    '"' +
    escaped.replace(/style/g, "sty\\le").replace(/classDef/g, "cl\\assDef") +
    '"'
  );
}

/** Expand finite source numbers without exponent spelling. Authored dimensions
 * and label offsets are source facts, never current renderer measurements. */
function sourceNumber(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value))
    return fail("SOURCE_NUMBER_INVALID");
  const negative = value < 0,
    absolute = Math.abs(value),
    text = String(absolute);
  if (!text.includes("e")) return (negative ? "-" : "") + text;
  const [coefficient, power] = text.split("e"),
    digits = coefficient!.replace(".", ""),
    point =
      (coefficient!.indexOf(".") < 0
        ? coefficient!.length
        : coefficient!.indexOf(".")) + Number(power);
  return (
    (negative ? "-" : "") +
    (point <= 0
      ? "0." + "0".repeat(-point) + digits
      : point >= digits.length
        ? digits + "0".repeat(point - digits.length)
        : digits.slice(0, point) + "." + digits.slice(point))
  );
}

const wardleyLabelOffset = (node: StructuralNativeObject): string =>
  node.labelOffsetX === undefined && node.labelOffsetY === undefined
    ? ""
    : node.labelOffsetX === undefined || node.labelOffsetY === undefined
      ? fail("LABEL_OFFSET_PAIR_UNREPRESENTABLE")
      : " label [" +
        sourceNumber(node.labelOffsetX) +
        ", " +
        sourceNumber(node.labelOffsetY) +
        "]";

/** Decimal source spelling preserves the exact current business value. */
function decimal(value: unknown): string {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 1
  )
    return fail("COORDINATE_INVALID");
  const text = String(value);
  if (!text.includes("e")) return text.includes(".") ? text : text + ".0";
  const [coefficient, power] = text.split("e"),
    digits = coefficient!.replace(".", ""),
    point =
      (coefficient!.indexOf(".") < 0
        ? coefficient!.length
        : coefficient!.indexOf(".")) + Number(power);
  return point <= 0
    ? "0." + "0".repeat(-point) + digits
    : point >= digits.length
      ? digits + "0".repeat(point - digits.length) + ".0"
      : digits.slice(0, point) + "." + digits.slice(point);
}

/** Called directly by the existing sole emitter. No second source writer,
 * parser text search, layout run or reconstructed identity is used. */
export function emitStructuralFamilySource(
  graph: GraphJsonV1,
  identity?: MermaidIdentityCollector,
): readonly string[] {
  const objects = assertStructuralNativeContent(graph),
    family = graph.metadata.diagramType as StructuralNativeFamily,
    root = graph.components[0]!,
    lines = [family + "-beta"];
  identity?.component(root.id, { kind: "diagram" }, 1);
  const add = (
    object: StructuralNativeObject,
    source: string,
    locator: Omit<StructuralIdentityLocator, "kind" | "family">,
  ): void => {
    lines.push(source);
    identity?.object(
      root.id,
      object.id,
      { kind: "structural-slot", family, ...locator },
      lines.length,
    );
  };
  if (family !== "ishikawa" && graph.metadata.title !== undefined)
    lines.push("title " + plain(graph.metadata.title));
  if (family === "ishikawa") {
    const problem = objects.find((object) => object.type === "problem")!,
      parentKey: Readonly<Record<string, string>> = {
        "cause-group": "problemId",
        cause: "groupId",
        "nested-cause-group": "causeId",
      };
    const visit = (
      object: StructuralNativeObject,
      path: readonly number[],
      depth: number,
    ): void => {
      add(object, "    ".repeat(depth) + plain(object.label), {
        collection: "tree",
        index: path.at(-1) ?? 0,
        path,
      });
      const children = objects
        .filter(
          (child) =>
            parentKey[child.type] &&
            child[parentKey[child.type]!] === object.id,
        )
        .slice()
        .sort((a, b) => Number(a.order) - Number(b.order));
      children.forEach((child, index) =>
        visit(child, [...path, index], depth + 1),
      );
    };
    visit(problem, [], 1);
  } else if (family === "cynefin") {
    const domains = new Map(
      objects
        .filter((object) => object.type === "domain")
        .map((object) => [String(object.name), object]),
    );
    for (const [index, name] of CYNEFIN_DOMAIN_NAMES.entries()) {
      const domain = domains.get(name)!;
      add(domain, "  " + name, {
        collection: "domains",
        index,
        nativeId: name,
      });
      objects
        .filter(
          (object) => object.type === "item" && object.domainId === domain.id,
        )
        .forEach((item, itemIndex) =>
          add(item, "    " + quoted(item.label), {
            collection: "items",
            index: itemIndex,
            nativeId: name,
          }),
        );
    }
    objects
      .filter((object) => object.type === "transition")
      .forEach((object, index) => {
        const from = objects.find((row) => row.id === object.sourceId)!,
          to = objects.find((row) => row.id === object.targetId)!;
        add(
          object,
          `  ${String(from.name)} --> ${String(to.name)}${object.label === undefined ? "" : " : " + quoted(object.label)}`,
          { collection: "transitions", index },
        );
      });
  } else {
    const nodes = objects.filter((object) =>
        ["anchor", "component"].includes(object.type),
      ),
      byId = new Map(nodes.map((object) => [object.id, object])),
      pipelines = objects.filter((object) => object.type === "pipeline"),
      memberOf = new Map<string, StructuralNativeObject>(),
      names = new Map<string, string>();
    for (const pipeline of pipelines)
      for (const id of pipeline.componentIds as readonly string[])
        memberOf.set(id, byId.get(String(pipeline.parentId))!);
    for (const node of nodes) {
      const parent = memberOf.get(node.id);
      names.set(
        node.id,
        parent
          ? String(parent.label) + "_" + String(node.label)
          : String(node.label),
      );
    }
    for (const object of objects.filter((object) => object.type === "map-size"))
      add(
        object,
        `size [${sourceNumber(object.width)}, ${sourceNumber(object.height)}]`,
        { collection: "size", index: 0 },
      );
    for (const object of objects.filter(
      (object) => object.type === "evolution-axis",
    )) {
      const boundaries = object.boundaries as readonly number[];
      const stages = (object.stages as readonly string[]).map(
        (stage, index) => {
          return (
            quoted(stage) +
            (boundaries.length ? "@" + decimal(boundaries[index]) : "")
          );
        },
      );
      add(object, "evolution " + stages.join(" -> "), {
        collection: "axes",
        index: 0,
      });
    }
    for (const object of objects.filter(
      (object) => object.type === "annotations-box",
    ))
      add(
        object,
        `annotations [${decimal(object.visibility)}, ${decimal(object.evolution)}]`,
        { collection: "annotationsBox", index: 0 },
      );
    for (const [type, collection] of [
      ["annotation", "annotations"],
      ["accelerator", "accelerators"],
      ["deaccelerator", "deaccelerators"],
    ] as const)
      objects
        .filter((object) => object.type === type)
        .forEach((object, index) =>
          add(
            object,
            type === "annotation"
              ? `annotation ${String(object.number)},[${decimal(object.visibility)}, ${decimal(object.evolution)}]${object.text === undefined ? "" : " " + quoted(object.text)}`
              : `${type} ${quoted(object.name)} [${decimal(object.visibility)}, ${decimal(object.evolution)}]`,
            { collection, index },
          ),
        );
    let nodeOrdinal = 0;
    for (const type of ["anchor", "component"])
      for (const node of nodes.filter(
        (object) => object.type === type && !memberOf.has(object.id),
      )) {
        add(
          node,
          `${type} ${wardleyString(node.label)} [${decimal(node.visibility)}, ${decimal(node.evolution)}]${wardleyLabelOffset(node)}${node.sourceStrategy === undefined ? "" : " (" + String(node.sourceStrategy) + ")"}${node.inertia === true ? " inertia" : ""}`,
          {
            collection: "nodes",
            index: nodeOrdinal++,
            nativeId: names.get(node.id)!,
          },
        );
      }
    pipelines.forEach((pipeline, index) => {
      const start = lines.length + 1,
        parent = byId.get(String(pipeline.parentId))!;
      lines.push("pipeline " + wardleyString(parent.label) + " {");
      for (const id of pipeline.componentIds as readonly string[]) {
        const node = byId.get(id)!;
        add(
          node,
          "  component " +
            wardleyString(node.label) +
            " [" +
            decimal(node.evolution) +
            "]" +
            wardleyLabelOffset(node),
          {
            collection: "nodes",
            index: nodeOrdinal++,
            nativeId: names.get(node.id)!,
          },
        );
      }
      lines.push("}");
      identity?.object(
        root.id,
        pipeline.id,
        { kind: "structural-slot", family, collection: "pipelines", index },
        start,
        lines.length,
      );
    });
    objects
      .filter((object) => object.type === "note")
      .forEach((object, index) =>
        add(
          object,
          `note ${wardleyString(object.text)} [${decimal(object.visibility)}, ${decimal(object.evolution)}]`,
          { collection: "notes", index },
        ),
      );
    objects
      .filter((object) => object.type === "dependency")
      .forEach((object, index) => {
        const port =
          object.flow === "forward"
            ? "+>"
            : object.flow === "backward"
              ? "+<"
              : object.flow === "bidirectional"
                ? "+<>"
                : "";
        // Unlike quoted node names, the dependency caption is an unquoted tail.
        if (typeof object.label === "string" && object.label.includes(";"))
          fail("WARDLEY_LINK_LABEL_UNREPRESENTABLE");
        const label =
          object.label === undefined ? "" : " ;" + plain(object.label);
        add(
          object,
          `${wardleyString(names.get(String(object.sourceId))!)}${port ? " " + port : ""} ${object.dashed === true ? "-.->" : "->"} ${wardleyString(names.get(String(object.targetId))!)}${label}`,
          { collection: "links", index },
        );
      });
    objects
      .filter((object) => object.type === "evolution")
      .forEach((object, index) =>
        add(
          object,
          `evolve ${wardleyString(names.get(String(object.componentId))!)} ${decimal(object.target)}`,
          { collection: "trends", index },
        ),
      );
  }
  return lines;
}
