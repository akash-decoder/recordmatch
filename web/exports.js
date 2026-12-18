function csvCell(value) {
  let text = String(value ?? "");
  const normalized = text.normalize("NFKC");
  if (/^[\t\r\n]|^\s*[=+@-]/u.test(normalized)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
function clientFile(rows) {
  return new Blob(
    [
      "\ufeff" +
        rows.map((row) => row.map(csvCell).join(",")).join("\r\n") +
        "\r\n",
    ],
    { type: "text/csv;charset=utf-8" },
  );
}
function saveBlob(blob, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
async function fingerprint() {
  const bytes = new TextEncoder().encode(
    JSON.stringify([run.result.model, run.data.headers, run.data.rows]),
  );
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}
async function saveCheckpoint() {
  const audit = {
    version: 1,
    model: run.result.model,
    digest: await fingerprint(),
    columns: run.data.column_ids,
    events: run.events,
  };
  const out = new Blob([JSON.stringify(audit)], { type: "application/json" });
  if (out.size > 10000000 || audit.events.length > 20000)
    throw Error(
      "History exceeds the restore limit. Download the cleaned file, pending pairs and mapping instead.",
    );
  saveBlob(out, "recordmatch-review.json");
}
function validateHistory(events) {
  if (!Array.isArray(events) || events.length > 20000)
    throw Error("Invalid checkpoint history.");
  const valid = new Set(run.result.pairs.map(id)),
    stack = [];
  for (const [revision, e] of events.entries()) {
    if (!e || !["merge", "separate", "defer", "undo"].includes(e.action))
      throw Error("Unrecognized decision.");
    const keys = ["action", "request_id", "revision", "timestamp"];
    if (e.action !== "undo") keys.push("a", "b");
    if (e.action === "merge") keys.push("keep", "confirm", "choices");
    if (
      Object.keys(e).some((k) => !keys.includes(k)) ||
      e.revision !== revision ||
      typeof e.request_id !== "string" ||
      !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(e.request_id) ||
      typeof e.timestamp !== "string" ||
      !Number.isFinite(Date.parse(e.timestamp)) ||
      new Date(e.timestamp).toISOString() !== e.timestamp
    )
      throw Error("Invalid decision metadata.");
    if (e.action === "undo") {
      if (!stack.pop()) throw Error("Invalid undo.");
      continue;
    }
    if (
      !Number.isInteger(e.a) ||
      !Number.isInteger(e.b) ||
      !valid.has(id([e.a, e.b]))
    )
      throw Error("Unknown record pair.");
    stack.push(e);
  }
  // Validate the active decisions in order before replacing any open review.
  const parent = run.data.rows.map((_, i) => i + 1);
  const apart = new Map(parent.map((n) => [n, new Set()]));
  const members = new Map(parent.map((n) => [n, [n]]));
  for (const e of stack) {
    const x = parent[e.a - 1],
      y = parent[e.b - 1];
    if (x === y || apart.get(x).has(y))
      throw Error("Conflicting checkpoint decisions.");
    if (e.action === "separate") {
      apart.get(x).add(y);
      apart.get(y).add(x);
    }
    if (e.action !== "merge") continue;
    const keep = e.keep,
      drop = keep === x ? y : x;
    const joined = members
      .get(x)
      .concat(members.get(y))
      .sort((a, b) => a - b);
    if (
      ![x, y].includes(keep) ||
      JSON.stringify(joined) !== JSON.stringify(e.confirm) ||
      !Array.isArray(e.choices) ||
      e.choices.length !== run.data.headers.length ||
      !e.choices.every((n) => n === x || n === y)
    )
      throw Error("Invalid group in checkpoint.");
    for (const n of joined) parent[n - 1] = keep;
    members.set(keep, joined);
    members.delete(drop);
    for (const n of apart.get(drop)) {
      apart.get(n).delete(drop);
      apart.get(n).add(keep);
      apart.get(keep).add(n);
    }
    apart.delete(drop);
  }
}
async function restoreCheckpoint(selected) {
  try {
    if (!selected) return;
    if (selected.size > 10000000) throw Error("Checkpoint exceeds 10 MB.");
    const before = run;
    const saved = JSON.parse(await selected.text());
    if (
      saved.version !== 1 ||
      saved.model !== run.result.model ||
      saved.digest !== (await fingerprint()) ||
      JSON.stringify(saved.columns) !== JSON.stringify(run.data.column_ids)
    )
      throw Error("Reopen the original CSV with the same column mapping.");
    if (
      run !== before ||
      !run.browser ||
      run.events.length ||
      !$("modal").open ||
      !$("restore") ||
      $("restore").files[0] !== selected
    )
      return;
    validateHistory(saved.events);
    run.events = saved.events;
    run.revision = saved.events.length;
    $("modal").close();
    init(run);
    notice("Review restored.");
  } catch (e) {
    notice(e instanceof SyntaxError ? "Invalid checkpoint JSON." : e.message);
  }
}
function reviewFiles() {
  modal(
    "Review history",
    `<p>Save the decisions and file fingerprint without copying contact values. To resume, import the same CSV with the same mapping and restore the JSON file.</p>
    ${btn("checkpoint", "Save checkpoint", "primary wide")}
    ${run.events.length ? "<p>To restore a different review, reopen the original CSV first.</p>" : '<label class="choice">Restore checkpoint<input type="file" id="restore" accept=".json"></label>'}`,
  );
  if ($("restore"))
    $("restore").onchange = () => restoreCheckpoint($("restore").files[0]);
}
function extraExport(name) {
  const positions = new Map(
    Object.keys(state.values).map((n, i) => [+n, i + 1]),
  );
  if (name === "mapping")
    saveBlob(
      clientFile([
        ["source_id", "survivor_id", "output_row"],
        ...Object.entries(state.target).map(([i, n]) => [
          i,
          n,
          positions.get(n),
        ]),
      ]),
      "mapping.csv",
    );
  if (name === "pending")
    saveBlob(
      clientFile([
        ["left", "right", "score", "status", "left_survivor", "right_survivor"],
        ...run.result.pairs
          .filter((p) => ["pending", "defer"].includes(state.status(p)))
          .map((p) => [
            p[0],
            p[1],
            p[2],
            state.status(p),
            state.target[p[0]],
            state.target[p[1]],
          ]),
      ]),
      "pending.csv",
    );
}
