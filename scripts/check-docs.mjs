import fs from "node:fs";
import { spawnSync } from "node:child_process";
const docs = ["README.md", "docs/getting-started.md", "docs/api-reference.md"];
fs.mkdirSync(".local", { recursive: true });
let n = 0;
for (const file of docs) {
  const blocks = fs.readFileSync(file, "utf8").split("```");
  for (let i = 1; i < blocks.length; i += 2) {
    const [lang, ...lines] = blocks[i].split(/\r?\n/);
    if (lang !== "js") continue;
    const test = spawnSync(process.execPath, ["--input-type=module", "-"], {
      input: lines
        .join("\n")
        .replaceAll("'diagram.svg'", "'.local/diagram.svg'"),
      encoding: "utf8",
    });
    if (test.status !== 0) throw Error(file + ":" + i + " " + test.stderr);
    console.log(file, ++n, "OK");
  }
}

if (n < 14) throw Error("Missing JavaScript examples");
