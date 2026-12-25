import {
  type MermaidFamilyId,
  type ComponentDefinition,
  type ComponentDefinitionRegistry,
} from "../types.js";
import { type JsonObject } from "../../domain/graph-json-v1/types.js";
import {
  createFamilyCatalogDefinition,
  createFamilyDefinitions,
} from "./schema-helpers.js";
import { familySpec as flowchartSpec } from "./flowchart.js";
import { familySpec as swimlanesSpec } from "./swimlanes.js";
import { familySpec as sequenceSpec } from "./sequence.js";
import { familySpec as classSpec } from "./class.js";
import { familySpec as stateSpec } from "./state.js";
import { familySpec as erSpec } from "./er.js";
import { familySpec as journeySpec } from "./journey.js";
import { familySpec as ganttSpec } from "./gantt.js";
import { familySpec as pieSpec } from "./pie.js";
import { familySpec as quadrantSpec } from "./quadrant.js";
import { familySpec as requirementSpec } from "./requirement.js";
import { familySpec as usecaseSpec } from "./usecase.js";
import { familySpec as gitgraphSpec } from "./gitgraph.js";
import { familySpec as c4Spec } from "./c4.js";
import { familySpec as mindmapSpec } from "./mindmap.js";
import { familySpec as timelineSpec } from "./timeline.js";
import { familySpec as zenumlSpec } from "./zenuml.js";
import { familySpec as sankeySpec } from "./sankey.js";
import { familySpec as xychartSpec } from "./xychart.js";
import { familySpec as blockSpec } from "./block.js";
import { familySpec as packetSpec } from "./packet.js";
import { familySpec as kanbanSpec } from "./kanban.js";
import { familySpec as architectureSpec } from "./architecture.js";
import { familySpec as radarSpec } from "./radar.js";
import { familySpec as eventmodelingSpec } from "./eventmodeling.js";
import { familySpec as treemapSpec } from "./treemap.js";
import { familySpec as vennSpec } from "./venn.js";
import { familySpec as ishikawaSpec } from "./ishikawa.js";
import { familySpec as wardleySpec } from "./wardley.js";
import { familySpec as cynefinSpec } from "./cynefin.js";
import { familySpec as treeviewSpec } from "./treeview.js";
import { familySpec as agentflowSpec } from "./agentflow.js";
import { familySpec as railroadSpec } from "./railroad.js";

export const FAMILY_DEFINITION_ENTRIES = Object.freeze([
  Object.freeze({
    id: "flowchart",
    catalog: createFamilyCatalogDefinition(flowchartSpec),
    spec: flowchartSpec,
  }),
  Object.freeze({
    id: "swimlanes",
    catalog: createFamilyCatalogDefinition(swimlanesSpec),
    spec: swimlanesSpec,
  }),
  Object.freeze({
    id: "sequence",
    catalog: createFamilyCatalogDefinition(sequenceSpec),
    spec: sequenceSpec,
  }),
  Object.freeze({
    id: "class",
    catalog: createFamilyCatalogDefinition(classSpec),
    spec: classSpec,
  }),
  Object.freeze({
    id: "state",
    catalog: createFamilyCatalogDefinition(stateSpec),
    spec: stateSpec,
  }),
  Object.freeze({
    id: "er",
    catalog: createFamilyCatalogDefinition(erSpec),
    spec: erSpec,
  }),
  Object.freeze({
    id: "journey",
    catalog: createFamilyCatalogDefinition(journeySpec),
    spec: journeySpec,
  }),
  Object.freeze({
    id: "gantt",
    catalog: createFamilyCatalogDefinition(ganttSpec),
    spec: ganttSpec,
  }),
  Object.freeze({
    id: "pie",
    catalog: createFamilyCatalogDefinition(pieSpec),
    spec: pieSpec,
  }),
  Object.freeze({
    id: "quadrant",
    catalog: createFamilyCatalogDefinition(quadrantSpec),
    spec: quadrantSpec,
  }),
  Object.freeze({
    id: "requirement",
    catalog: createFamilyCatalogDefinition(requirementSpec),
    spec: requirementSpec,
  }),
  Object.freeze({
    id: "usecase",
    catalog: createFamilyCatalogDefinition(usecaseSpec),
    spec: usecaseSpec,
  }),
  Object.freeze({
    id: "gitgraph",
    catalog: createFamilyCatalogDefinition(gitgraphSpec),
    spec: gitgraphSpec,
  }),
  Object.freeze({
    id: "c4",
    catalog: createFamilyCatalogDefinition(c4Spec),
    spec: c4Spec,
  }),
  Object.freeze({
    id: "mindmap",
    catalog: createFamilyCatalogDefinition(mindmapSpec),
    spec: mindmapSpec,
  }),
  Object.freeze({
    id: "timeline",
    catalog: createFamilyCatalogDefinition(timelineSpec),
    spec: timelineSpec,
  }),
  Object.freeze({
    id: "zenuml",
    catalog: createFamilyCatalogDefinition(zenumlSpec),
    spec: zenumlSpec,
  }),
  Object.freeze({
    id: "sankey",
    catalog: createFamilyCatalogDefinition(sankeySpec),
    spec: sankeySpec,
  }),
  Object.freeze({
    id: "xychart",
    catalog: createFamilyCatalogDefinition(xychartSpec),
    spec: xychartSpec,
  }),
  Object.freeze({
    id: "block",
    catalog: createFamilyCatalogDefinition(blockSpec),
    spec: blockSpec,
  }),
  Object.freeze({
    id: "packet",
    catalog: createFamilyCatalogDefinition(packetSpec),
    spec: packetSpec,
  }),
  Object.freeze({
    id: "kanban",
    catalog: createFamilyCatalogDefinition(kanbanSpec),
    spec: kanbanSpec,
  }),
  Object.freeze({
    id: "architecture",
    catalog: createFamilyCatalogDefinition(architectureSpec),
    spec: architectureSpec,
  }),
  Object.freeze({
    id: "radar",
    catalog: createFamilyCatalogDefinition(radarSpec),
    spec: radarSpec,
  }),
  Object.freeze({
    id: "eventmodeling",
    catalog: createFamilyCatalogDefinition(eventmodelingSpec),
    spec: eventmodelingSpec,
  }),
  Object.freeze({
    id: "treemap",
    catalog: createFamilyCatalogDefinition(treemapSpec),
    spec: treemapSpec,
  }),
  Object.freeze({
    id: "venn",
    catalog: createFamilyCatalogDefinition(vennSpec),
    spec: vennSpec,
  }),
  Object.freeze({
    id: "ishikawa",
    catalog: createFamilyCatalogDefinition(ishikawaSpec),
    spec: ishikawaSpec,
  }),
  Object.freeze({
    id: "wardley",
    catalog: createFamilyCatalogDefinition(wardleySpec),
    spec: wardleySpec,
  }),
  Object.freeze({
    id: "cynefin",
    catalog: createFamilyCatalogDefinition(cynefinSpec),
    spec: cynefinSpec,
  }),
  Object.freeze({
    id: "treeview",
    catalog: createFamilyCatalogDefinition(treeviewSpec),
    spec: treeviewSpec,
  }),
  Object.freeze({
    id: "agentflow",
    catalog: createFamilyCatalogDefinition(agentflowSpec),
    spec: agentflowSpec,
  }),
  Object.freeze({
    id: "railroad",
    catalog: createFamilyCatalogDefinition(railroadSpec),
    spec: railroadSpec,
  }),
]);

export const PRODUCTION_COMPONENT_DEFINITIONS = Object.freeze(
  FAMILY_DEFINITION_ENTRIES.flatMap((entry) =>
    createFamilyDefinitions(entry.spec),
  ),
);

const productionDefinitionsByFamily = new Map<
  MermaidFamilyId,
  readonly ComponentDefinition<JsonObject>[]
>();

for (const entry of FAMILY_DEFINITION_ENTRIES) {
  productionDefinitionsByFamily.set(
    entry.id,
    Object.freeze(
      PRODUCTION_COMPONENT_DEFINITIONS.filter(
        (item) => item.semanticFamily === entry.id,
      ),
    ),
  );
}

export function registerProductionFamilyDefinitions(
  registry: ComponentDefinitionRegistry,
): void {
  for (const definition of PRODUCTION_COMPONENT_DEFINITIONS)
    registry.register(definition);
}

export function getProductionFamilyDefinitions(
  id: MermaidFamilyId,
): readonly ComponentDefinition<JsonObject>[] {
  const definitions = productionDefinitionsByFamily.get(id);
  if (!definitions) throw new Error(`UNKNOWN_FAMILY_DEFINITIONS:${id}`);
  return definitions;
}
