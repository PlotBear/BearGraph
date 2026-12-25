import { fields } from "./fields";
export function mountGuides() {
  const topics = document.getElementById("topics")!,
    guides = document.getElementById("guides")!;
  const files = import.meta.glob<string>("../docs/*.md", {
    query: "?raw",
    import: "default",
    eager: true,
  });
  const pages = new Map<string, HTMLElement>();
  const links = new Map<string, HTMLAnchorElement>();
  function inline(element: HTMLElement, line: string) {
    line.split("`").forEach((text, i) => {
      if (i % 2) {
        const code = document.createElement("code");
        code.textContent = text;
        element.append(code);
      } else element.append(text);
    });
  }
  function block(body: string, lang: string) {
    if (lang === "text") {
      const pre = document.createElement("pre");
      pre.className = "diagram";
      pre.textContent = body;
      return pre;
    }
    const box = document.createElement("div"),
      copy = document.createElement("button"),
      pre = document.createElement("pre");
    box.className = "snippet";
    copy.textContent = "Copy " + lang;
    pre.textContent = body;
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(body);
        copy.textContent = "Copied";
      } catch {
        copy.textContent = "Select text";
      }
      setTimeout(() => (copy.textContent = "Copy " + lang), 1400);
    };
    box.append(copy, pre);
    return box;
  }
  for (const id of [
    "getting-started",
    "api-reference",
    "graph-json",
    "renderer",
    "validator",
    "exporters",
    "examples",
    "architecture",
    "introduction",
  ]) {
    const body = files["../docs/" + id + ".md"].replaceAll("\r", "");
    const article = document.createElement("div");
    article.id = id;
    const link = document.createElement("a");
    link.href = "#" + id;
    link.textContent = body.split("\n")[0].slice(2);
    topics.append(link);
    links.set(id, link);
    const index = document.createElement("div");
    index.className = "index";
    if (id === "getting-started") {
      const example = body.split("```js\n")[1].split("```")[0];
      document
        .getElementById("quick-example")!
        .append(block(example.trimEnd(), "js"));
    }
    body.split("```").forEach((part, i) => {
      if (i % 2) {
        const [lang, ...lines] = part.split("\n");
        article.append(block(lines.join("\n").trimEnd(), lang));
        return;
      }
      let table: HTMLTableElement | undefined;
      for (const line of part.trim().split("\n")) {
        if (!line) continue;
        if (line.startsWith("| ")) {
          if (line.startsWith("| ---")) continue;
          const header = !table;
          if (!table) {
            const wrap = document.createElement("div");
            wrap.className = "support";
            table = document.createElement("table");
            table.setAttribute("aria-label", "Family support");
            table.createTHead();
            table.createTBody();
            wrap.append(table);
            article.append(wrap);
          }
          const row = (header ? table.tHead! : table.tBodies[0]).insertRow();
          for (const value of line.slice(1, -1).split("|")) {
            const cell = document.createElement(header ? "th" : "td");
            cell.textContent = value.trim();
            row.append(cell);
          }
          continue;
        }
        table = undefined;
        const section = line.startsWith("## "),
          heading = line.startsWith("# ");
        const el = document.createElement(
          section ? "h4" : heading ? "h3" : "p",
        );
        inline(el, line.replace(/^#+ /, ""));
        article.append(el);
        if (heading) article.append(index);
        if (section) {
          const a = document.createElement("a");
          a.textContent = el.textContent;
          el.id =
            id +
            "-" +
            el.textContent!.toLowerCase().replace(/[^a-z0-9]+/g, "-");
          a.href = "#" + el.id;
          index.append(a);
        }
      }
    });
    if (id === "graph-json") article.append(fields());
    pages.set(id, article);
  }
  function show() {
    const hash = location.hash.slice(1);
    const id =
      [...pages.keys()].find((k) => hash === k || hash.startsWith(k + "-")) ??
      "getting-started";
    guides.replaceChildren(pages.get(id)!);
    for (const [k, link] of links)
      link.setAttribute("aria-current", String(k === id));
    if (hash.startsWith(id)) document.getElementById(hash)?.scrollIntoView();
  }
  window.addEventListener("hashchange", show);
  show();
}
