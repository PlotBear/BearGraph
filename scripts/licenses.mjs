import { readFileSync, writeFileSync, readdirSync } from "node:fs";
const read = (p) => readFileSync(p, "utf8");
const lock = JSON.parse(read("package-lock.json")).packages;
let csv = "Name,Version,License,Use,Distribution,Review\n";
let notice =
  "# Notices\n\nBearGraph protocol, renderer and Mermaid emission adapted from work © 2026 nick. The v1 schema uses a new identifier and format. See LICENSE for MIT terms.\n\nThe playground bundles code from the following runtime packages. The npm library resolves its runtime dependencies externally.\n";
for (const [path, pkg] of Object.entries(lock)) {
  if (!path) continue;
  const name = path.split("node_modules/").pop();
  const leafer = /^(leafer-ui$|@leafer(?:-ui|-in)?\/)/.test(name);
  if (
    name === "khroma" &&
    pkg.version === "2.1.0" &&
    read(path + "/license").includes("The MIT License")
  )
    pkg.license = "MIT";
  const review = {
    MIT: "Keep copyright and permission",
    "BSD-3-Clause":
      "Keep license and disclaimer and follow non-endorsement clause",
    ISC: "Retain copyright and permission",
    "Apache-2.0": "Check NOTICE and modified files",
    "MPL-2.0": "Review source obligations before redistribution",
  }[pkg.license];
  if (!review || (!pkg.dev && !["MIT", "BSD-3-Clause"].includes(pkg.license)))
    throw Error("Review " + path);
  const usage = leafer ? "optional renderer" : Object.hasOwn(lock[""].dependencies, name)
    ? "direct runtime"
    : Object.hasOwn(lock[""].devDependencies, name)
      ? "direct tool"
      : pkg.dev
        ? "tool dependency"
        : "transitive runtime";
  csv +=
    [
      name,
      pkg.version,
      pkg.license,
      usage,
      leafer ? "optional peer / site bundle" : pkg.dev ? "excluded" : "external npm dependency / site bundle",
      review,
    ].join(",") + "\n";
  if (leafer && name !== "leafer-ui" &&
      read(path + "/LICENSE").trim() !== read("node_modules/leafer-ui/LICENSE").trim())
    throw Error("Review separate license for " + path);
  if (!pkg.dev || name === "leafer-ui") {
    const file = readdirSync(path).find((n) =>
      /^license(\.md|\.txt)?$/i.test(n),
    );
    if (!file) throw Error(path);
    notice +=
      "\n## " +
      name +
      " " +
      pkg.version +
      "\n\n" +
      read(path + "/" + file)
        .replaceAll("\r", "")
        .trim()
        .split("\n")
        .map((line) => line.trimEnd())
        .join("\n") +
      "\n";
  }
}
notice +=
  "\n## Mermaid attribution\n\nExample data © 2026 nick (MIT, see LICENSE). The examples and mindmap shape formulas include adaptations from Mermaid. No Mermaid runtime is distributed.\n\n" +
  read("licenses/Mermaid.txt").replaceAll("\r", "").trim() +
  "\n";
writeFileSync("licenses.csv", csv);
writeFileSync("NOTICE.md", notice);
