import { type MermaidFamilyId } from "./types.js";

/** 11.x 完全不存在、12.x 才加入的家族。 */
export const MERMAID_FAMILIES_ADDED_IN_12: ReadonlySet<MermaidFamilyId> =
  new Set<MermaidFamilyId>([
    "agentflow",
    "cynefin",
    "eventmodeling",
    "ishikawa",
    "railroad",
    "swimlanes",
    "treeview",
    "usecase",
    "venn",
    "wardley",
  ]);
