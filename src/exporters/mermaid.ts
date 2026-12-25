import { graphJsonToMermaid, type MermaidEmitOptions } from "../core/index.js";
import { validateBearGraph } from "../validator/index.js";
import { fail, GraphValidator } from "../validator/index.js";
function reject(path: string): never {
  return fail(
    "UNSUPPORTED_MERMAID",
    path,
    "Only simple directed flowcharts with plain text are supported",
  );
}
function only(o: object, allowed: string[], path: string) {
  for (const k of Object.keys(o))
    if (!allowed.includes(k)) reject(path + "/" + k);
}
function label(data: Record<string, unknown>, p: string) {
  only(data, ["label"], p);
  if (
    typeof data.label !== "string" ||
    !data.label.trim() ||
    /[\r\n\x00-\x1f]/.test(data.label)
  )
    reject(p + "/label");
  return data.label.replace(/[#"<>|&`]/g, (c) => "#" + c.charCodeAt(0) + ";");
}
export class MermaidExporter {
  static export(
    input: unknown,
    options: MermaidEmitOptions = { includeDiagramTheme: false },
  ) {
    const g = GraphValidator.read(input);
    if (g.components.some((n) => n.libraryRef === "core")) {
      const result = validateBearGraph(g);
      if (!result.valid) reject(result.issues[0]?.jsonPointer ?? "/");
      return graphJsonToMermaid(result.value, {
        includeDiagramTheme: false,
        ...options,
      });
    }
    if (g.metadata.diagramType !== "flowchart" || !g.components.length)
      reject("/metadata/diagramType");
    only(
      g.metadata,
      options.includeDiagramTheme
        ? ["diagramType"]
        : ["diagramType", "diagramTheme"],
      "/metadata",
    );
    if (g.assets.length) reject("/assets");
    only(g.theme.tokens, [], "/theme/tokens");
    if (g.page.background) reject("/page/background");
    const lines = ["flowchart LR"],
      ids = new Map<string, string>();
    g.components.forEach((n, i) => {
      const p = "/components/" + i;
      if (
        n.kind !== "flowchart.node" ||
        n.placement.parentId !== null ||
        n.rotation ||
        n.assetRef ||
        n.placement.mode !== "free" ||
        n.placement.slotId ||
        n.ports.some((port) => port.bind.scope !== "component")
      )
        reject(p);
      only(n.layout, ["nodeShape"], p + "/layout");
      if (n.layout.nodeShape !== undefined && n.layout.nodeShape !== "rect")
        reject(p + "/layout/nodeShape");
      only(n.style, [], p + "/style");
      const id = "N" + i;
      ids.set(n.id, id);
      lines.push("  " + id + '["' + label(n.data, p + "/data") + '"]');
    });
    g.connections.forEach((e, i) => {
      const p = "/connections/" + i;
      if (
        e.kind !== "connection.flow" ||
        e.ownerId !== null ||
        e.source.objectId ||
        e.target.objectId ||
        e.style.endMarker !== "arrow"
      )
        reject(p);
      only(e.style, ["endMarker", "lineType"], p + "/style");
      if (e.style.lineType && e.style.lineType !== "solid")
        reject(p + "/style/lineType");
      const text = Object.keys(e.data).length
        ? '|"' + label(e.data, p + "/data") + '"|'
        : "";
      lines.push(
        "  " +
          ids.get(e.source.componentId) +
          " -->" +
          text +
          " " +
          ids.get(e.target.componentId),
      );
    });
    return lines.join("\n") + "\n";
  }
}
