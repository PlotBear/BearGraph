import { type ComponentV1 } from "../../domain/graph-json-v1/types.js";
import {
  type FlowCommentShape,
  canonicalFlowCommentShape,
} from "../../shapes/flow-comment-geometry.js";

export function flowCommentShape(
  component: ComponentV1,
): FlowCommentShape | undefined {
  if (
    component.semanticFamily !== "flowchart" ||
    component.semanticKind !== "node"
  )
    return undefined;
  return canonicalFlowCommentShape(
    component.layout.nodeShape ?? component.data.shape,
  );
}
