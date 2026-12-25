import { mountGuides } from "./guides";
mountGuides();
import {
  GraphDocument,
  GraphValidator,
  GraphRenderer,
  createCanvas,
  DIAGRAM_THEMES,
  type DiagramThemeId,
  MermaidExporter,
  type Graph,
} from "@plotbear-labs/beargraph";
import flow from "../examples/flowchart/graph.json";
import er from "../examples/er/graph.json";
const $ = (id: string) => document.getElementById(id)!;
const select = $("sample") as HTMLSelectElement,
  stage = $("stage");
const theme = $("theme") as HTMLSelectElement;
for (const item of DIAGRAM_THEMES)
  theme.append(new Option(item.nameEn, item.id));
const surface = createCanvas({
  container: stage,
  onStateChange: ({ state, revision }) => {
    stage.dataset.state = state;
    stage.dataset.revision = String(revision);
  },
});
window.addEventListener("pagehide", (e) => {
  if (!e.persisted) void surface.dispose();
});
const missing = structuredClone(flow);
Reflect.deleteProperty(missing.components[0].bounds, "x");
const samples: Record<string, unknown> = {
  flowchart: flow,
  er,
  missing,
  unsupported: {
    ...flow,
    metadata: { diagramType: "class" },
    components: [],
    connections: [],
    geometry: {},
  },
};
type Sample = Graph;
const gallery: Record<string, Sample> = {};
const names: Record<string, string> = {
  agentflow: "Agent Flow",
  c4: "C4",
  cynefin: "Cynefin",
  "editor-workflow": "Flowchart · Services",
  "order-flow": "Flowchart · Review",
  "er-complex-order": "ER · Orders",
  "er-model": "ER · Vehicles",
  eventmodeling: "Event Modeling",
  gitgraph: "Git Graph",
  treeview: "Tree View",
  usecase: "Use Case",
  xychart: "XY Chart",
  zenuml: "ZenUML",
};
const group = document.createElement("optgroup");
group.label = "English BearGraph documents";
const titles: Record<string, string> = {};
for (const [file, raw] of Object.entries(
  import.meta.glob<string>("../examples/gallery/*.json", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
)) {
  const sample: Sample = JSON.parse(raw),
    id = sample.id,
    name = id.replace(/-official$/, "");
  titles[id] = names[name] ?? name[0].toUpperCase() + name.slice(1);
  gallery[id] = sample;
  samples[id] = sample;
  group.append(new Option(titles[id], id));
}
select.prepend(group);
let generation = 0;
let graph: Graph,
  mode: "svg" | "canvas" = "svg",
  tab = "json",
  view = { zoom: 1, x: 0, y: 0 };
function pressed(id: string, active: boolean) {
  $(id).setAttribute("aria-pressed", String(active));
}
function source() {
  for (const id of ["json", "recipe", "output"]) pressed(id, id === tab);
  const sample = gallery[select.value];
  $("recipe").hidden = !sample;
  $("output").hidden = !sample;
  const recipe = [
    "// Run from the built repository root with Node 22",
    "import { GraphDocument, GraphRenderer } from '@plotbear-labs/beargraph'",
    "import example from './examples/gallery/" +
      select.value +
      ".json' with { type: 'json' }",
    "import { writeFileSync } from 'node:fs'",
    "",
    "let doc = new GraphDocument(example)",
    ...(graph.metadata.diagramTheme
      ? ["doc = doc.setTheme(" + JSON.stringify(theme.value) + ")"]
      : []),
    ...(select.value === "mindmap-official" &&
    $("rename").textContent === "Rename Apps"
      ? [
          "const root = example.components[0]",
          "const branch = root.data.objects.find(o => o.label === 'Tools')",
          "doc = doc.updateObject(root.id, branch.id, { label: 'Apps' })",
        ]
      : []),
    "const graph = doc.toJSON()",
    "const svg = GraphRenderer.svg(graph)",
    "writeFileSync('diagram.svg', svg)",
  ].join("\n");
  $("source").textContent =
    tab === "output"
      ? MermaidExporter.export(graph)
      : tab === "recipe"
        ? recipe
        : JSON.stringify(graph, null, 2);
  $("source").scrollTop = 0;
}
async function draw() {
  const token = ++generation;
  for (const id of ["svg", "canvas"]) pressed(id, id === mode);
  $("scale").textContent = Math.round(view.zoom * 100) + "%";

  $("note").textContent = "";
  const enable = (id: string, flag: boolean) =>
    (($(id) as HTMLButtonElement).disabled = !flag);
  for (const id of ["saveSVG", "savePNG", "saveMMD"]) enable(id, false);
  try {
    const result = await surface.load(graph, undefined, {
      backend: mode,
      viewport: view,
    });
    if (result !== "applied" || token !== generation) return;
    enable("saveSVG", true);
    enable("savePNG", true);
    const original = gallery[select.value];
    $("saveMMD").textContent = "Mermaid ↓";
    if (original) {
      enable("saveMMD", true);
      $("note").textContent = graph.geometry?.scene
        ? "Embedded vector scene · Mermaid is export only."
        : "BearGraph v1 · object styles and supplied paths.";
      return;
    }
    try {
      MermaidExporter.export(graph);
      enable("saveMMD", true);
    } catch {
      $("note").textContent = "This basic sample has no Mermaid mapping.";
    }
  } catch (e) {
    if (token !== generation) return;
    $("note").textContent = String(e);
    stage.textContent = "Unable to render this example";
  }
}
function fit() {
  view = { zoom: 1, x: 0, y: 0 };
  draw();
}
function load() {
  const input = samples[select.value];
  $("status").textContent = GraphValidator.validate(input).valid
    ? "✓ Valid BearGraph v1"
    : "Invalid JSON";
  graph = new GraphDocument(input).toJSON();
  $("rename").hidden = select.value !== "mindmap-official";
  $("rename").textContent = "Rename Tools";
  if (theme.value !== "paper")
    graph = new GraphDocument(graph)
      .setTheme(theme.value as DiagramThemeId)
      .toJSON();
  tab = "json";
  source();
  fit();
}
function route() {
  const id = location.hash.slice(1);
  if (!Object.hasOwn(samples, id)) return;
  select.value = id;
  load();
  $("playground").scrollIntoView();
}
window.addEventListener("hashchange", route);
select.onchange = () => {
  history.replaceState(null, "", "#" + select.value);
  load();
};
for (const id of ["svg", "canvas"])
  $(id).onclick = () => {
    mode = id as "canvas" | "svg";
    draw();
  };
for (const id of ["json", "recipe", "output"])
  $(id).onclick = () => {
    tab = id;
    source();
  };
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("source").textContent ?? "");
    $("copy").textContent = "Copied";
  } catch {
    $("copy").textContent = "Select text";
  }
  setTimeout(() => ($("copy").textContent = "Copy"), 1400);
};
$("fit").onclick = fit;
function frame() {
  const b = graph.geometry?.scene?.viewBox;
  return b ? { width: b[2], height: b[3] } : graph.page;
}
function zoom(factor: number) {
  const z = Math.max(0.25, Math.min(16, view.zoom * factor)),
    ratio = z / view.zoom;
  view = {
    zoom: z,
    x: (frame().width / 2) * (1 - ratio) + view.x * ratio,
    y: (frame().height / 2) * (1 - ratio) + view.y * ratio,
  };
  draw();
}
$("in").onclick = () => zoom(1.25);
$("out").onclick = () => zoom(0.8);
let drag: { x: number; y: number } | undefined;
stage.onpointerdown = (e) => {
  stage.setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY };
};
stage.onlostpointercapture = () => (drag = undefined);
stage.onpointermove = (e) => {
  if (!drag || !stage.firstElementChild) return;
  const rect = stage.firstElementChild.getBoundingClientRect();
  const k = Math.max(frame().width / rect.width, frame().height / rect.height);
  view.x += (e.clientX - drag.x) * k;
  view.y += (e.clientY - drag.y) * k;
  drag = { x: e.clientX, y: e.clientY };
  draw();
};
async function save(ext: string) {
  try {
    const filename = graph.id + "." + ext;
    const blob =
      ext === "png"
        ? await surface.png()
        : ext === "svg"
          ? new Blob([surface.svg()], {
              type: "image/svg+xml",
            })
          : new Blob([surface.mermaid()], { type: "text/plain" });
    const link = document.createElement("a");
    link.download = filename;
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } catch (e) {
    $("note").textContent = String(e);
  }
}
for (const ext of ["svg", "png", "mmd"])
  $("save" + ext.toUpperCase()).onclick = () => save(ext);
function thumbnail(sample: Sample) {
  const img = new Image();
  img.alt = "";
  img.loading = "lazy";
  const url = URL.createObjectURL(
    new Blob([GraphRenderer.svg(sample)], {
      type: "image/svg+xml",
    }),
  );
  img.onload = () => URL.revokeObjectURL(url);
  img.src = url;
  return img;
}
const filter = $("filter") as HTMLInputElement;
const cards = Object.entries(gallery).map(([id, sample]) => {
  const link = document.createElement("a");
  link.href = "#" + id;
  const title = document.createElement("strong");
  title.textContent = titles[id] + " ↗";
  link.append(thumbnail(sample), title);
  link.onclick = () => {
    if (location.hash === link.hash) route();
  };
  return link;
});
function search() {
  const matches = cards.filter((a) =>
    a.textContent!.toLowerCase().includes(filter.value.toLowerCase().trim()),
  );
  document.querySelector(".cards")!.replaceChildren(...matches);
  $("count").textContent = matches.length + " of " + cards.length;
}
filter.oninput = search;
search();
$("preview").replaceChildren(thumbnail(gallery["er-complex-order"]));
select.value = "mindmap-official";
load();
route();
$("expand").onclick = () => {
  const wide = $("playground").classList.toggle("wide");
  $("expand").textContent = wide ? "Split" : "Expand";
  $("playground").scrollIntoView();
};

theme.onchange = () => {
  graph = new GraphDocument(graph)
    .setTheme(theme.value as DiagramThemeId)
    .toJSON();
  source();
  draw();
};
$("rename").onclick = () => {
  const node = graph.components[0];
  const branch = (node.data.objects as { label: string; id: string }[]).find(
    (o) => o.label === "Tools" || o.label === "Apps",
  )!;
  const label = branch.label === "Tools" ? "Apps" : "Tools";
  graph = new GraphDocument(graph)
    .updateObject(node.id, branch.id, { label })
    .toJSON();
  $("rename").textContent = "Rename " + label;
  source();
  draw();
};
