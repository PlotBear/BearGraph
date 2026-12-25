import { Ajv2020 } from "ajv/dist/2020.js";
import standaloneCode from "ajv/dist/standalone/index.js";
import { build } from "esbuild";
import schema from "../dist/spec/schema.json" with { type: "json" };

// The source validator runs in development. Ship static functions to CSP hosts.
const ajv = new Ajv2020({
  allErrors: true,
  strict: true,
  code: { source: true, esm: true },
});
const { allOf: _contracts, ...base } = schema;
const envelope = { ...base, $id: schema.$id + "/envelope" };
ajv.compile(schema);
ajv.compile(envelope);
const contents = standaloneCode(ajv, {
  validateSchema: schema.$id,
  validateEnvelope: envelope.$id,
});
await build({
  stdin: { contents, resolveDir: process.cwd() },
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  minifyWhitespace: true,
  outfile: "dist/core/domain/graph-json-v1/schema-validator.js",
});
