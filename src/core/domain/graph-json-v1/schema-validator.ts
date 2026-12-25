import { Ajv2020 } from "ajv/dist/2020.js";
import schema from "../../../spec/schema.json" with { type: "json" };
const ajv = new Ajv2020({ allErrors: true, strict: true });
export const validateSchema = ajv.compile<unknown>(schema);
const { allOf: _, ...envelope } = schema;
export const validateEnvelope = ajv.compile<unknown>({
  ...envelope,
  $id: schema.$id + "/envelope",
});
