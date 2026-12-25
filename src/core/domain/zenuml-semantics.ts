/** Cross-field invariants shared by registry validation and native rendering.
 * Valid legacy rows may omit optional fields; call bodies require their owning call. */
export function validateZenUmlScopes(
  rows: readonly Record<string, unknown>[],
  issue: (pointer: string, code: string, message: string) => void,
): void {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const visited = new Set<unknown>();
  const blocks = new Set<unknown>();
  rows.forEach((row, index) => {
    const pointer = `/objects/${index}`;
    const parent = byId.get(row.parentId);
    if (row.branch !== undefined && parent?.type !== "conditional")
      issue(
        pointer + "/branch",
        "ZENUML_BRANCH_PARENT_INVALID",
        "Branches require a conditional parent.",
      );
    if (row.branch === "else" && parent?.hasElse === false)
      issue(
        pointer + "/branch",
        "ZENUML_ELSE_INVALID",
        "An else event cannot belong to a conditional with hasElse=false.",
      );
    let enclosing = parent;
    const ancestors = new Set<unknown>();
    while (
      enclosing &&
      enclosing.type !== "sync-call" &&
      !ancestors.has(enclosing.id)
    ) {
      ancestors.add(enclosing.id);
      enclosing = byId.get(enclosing.parentId);
    }
    if (row.type === "nested-block" && parent?.type !== "sync-call")
      issue(
        pointer + "/parentId",
        "ZENUML_CALL_BLOCK_PARENT_MISSING",
        "A call body requires its owning sync call.",
      );
    if (
      row.type === "return" &&
      row.replyStyle !== "arrow" &&
      enclosing?.type !== "sync-call" &&
      (row.callId !== undefined ||
        row.fromId !== undefined ||
        row.toId !== undefined)
    )
      issue(
        pointer,
        "ZENUML_RETURN_CALL_MISMATCH",
        "Program-level implicit returns cannot carry call or endpoint overrides.",
      );
    if (
      row.type === "sync-call" &&
      enclosing?.type === "sync-call" &&
      row.fromId === undefined
    )
      issue(
        pointer + "/fromId",
        "ZENUML_NESTED_CALLER_MISSING",
        "Nested calls require their actual caller endpoint.",
      );
    if (
      row.type === "return" &&
      row.replyStyle === "arrow" &&
      (typeof row.fromId !== "string" || typeof row.toId !== "string")
    )
      issue(
        pointer,
        "ZENUML_REPLY_ENDPOINTS_MISSING",
        "Explicit replies require both endpoints.",
      );
    if (row.type === "return" && row.callId !== undefined) {
      const call = byId.get(row.callId);
      if (
        enclosing?.id !== row.callId ||
        (row.fromId !== undefined && row.fromId !== call?.toId) ||
        (row.toId !== undefined && row.toId !== call?.fromId)
      )
        issue(
          pointer + "/callId",
          "ZENUML_RETURN_CALL_MISMATCH",
          "Returns must reference their enclosing call and reverse its endpoints.",
        );
    }
    if (row.type === "nested-block" && row.parentId !== undefined) {
      if (blocks.has(row.parentId))
        issue(
          pointer + "/parentId",
          "ZENUML_CALL_BLOCK_DUPLICATE",
          "A call can own only one body block.",
        );
      blocks.add(row.parentId);
    }
    const path = new Set<unknown>();
    let current: Record<string, unknown> | undefined = row;
    while (current && !visited.has(current.id)) {
      if (path.has(current.id)) {
        issue(
          pointer + "/parentId",
          "ZENUML_SCOPE_CYCLE",
          "ZenUML scope membership must be acyclic.",
        );
        break;
      }
      path.add(current.id);
      current = byId.get(current.parentId);
    }
    for (const id of path) visited.add(id);
  });
}
