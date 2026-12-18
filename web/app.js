"use strict";
const $ = (id) => document.getElementById(id);
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const icon = (name) =>
  '<svg aria-hidden="true" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" viewBox="0 0 24 24" fill="none">' +
  ICONS[name] +
  "</svg>";
const btn = (cmd, label, kind = "", title = "", disabled = false) =>
  `<button data-cmd="${cmd}" class="${kind}" ${title ? 'aria-label="' + esc(title) + '" title="' + esc(title) + '"' : ""} ${disabled ? "disabled" : ""}>${label}</button>`;
const fields = [
  "Given name",
  "Surname",
  "Street number",
  "Street address",
  "Suburb",
  "Postcode",
];
const columns = [
  "given_name",
  "surname",
  "street_number",
  "address_1",
  "suburb",
  "postcode",
];
const labels = {
  pending: "To review",
  separate: "Kept separate",
  defer: "Later",
  merge: "Merged",
};
const key = () => crypto.randomUUID();
let run,
  state,
  active,
  current,
  shown,
  tab = "pending",
  search = "",
  searching = false,
  locked = false,
  timer;
const pct = (s) =>
  s === 1
    ? "100%"
    : s > 0.999
      ? (s * 100).toFixed(3) + "%"
      : (s * 100).toFixed(1) + "%";
const raw = (i) => run.data.rows[i - 1];
const display = (row) =>
  run.data.column_ids
    .slice(0, 2)
    .map((i) => row[i])
    .join(" ")
    .trim() || "Unnamed";
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const id = (p) => p[0] + "-" + p[1];
const api = async (path, options = {}) => {
  const res = await fetch("/api/" + path, {
    ...options,
    headers: { "X-RecordMatch": "1", ...options.headers },
  });
  if (!res.ok) {
    const problem = await res.json().catch(() => ({}));
    throw Error(problem.detail || "Could not complete this request.");
  }
  return res.status === 204 ? null : res;
};
function notice(message) {
  clearTimeout(timer);
  if ($("modal").open) $("problem").textContent = message;
  else {
    $("message").textContent = message;
    timer = setTimeout(() => ($("message").textContent = ""), 4800);
  }
}
function modal(title, inner) {
  $("modal").innerHTML =
    `<div class="row"><h2 id="modal-title">${esc(title)}</h2>${btn("close", icon("X"), "square", "Close")}</div>${inner}<p id="problem" role="alert"></p>`;
  if (!$("modal").open) $("modal").showModal();
}
function replay() {
  const target = {},
    values = {},
    groups = {},
    apart = [],
    later = new Set(),
    history = [];
  run.data.rows.forEach((r, i) => {
    target[i + 1] = i + 1;
    values[i + 1] = r;
    groups[i + 1] = [i + 1];
  });
  for (const e of run.events)
    e.action === "undo" ? history.pop() : history.push(e);
  for (const e of history) {
    if (e.action === "separate") apart.push([e.a, e.b]);
    if (e.action === "defer") later.add(e.a + "-" + e.b);
    if (e.action !== "merge") continue;
    const x = target[e.a],
      y = target[e.b],
      keep = e.keep,
      drop = keep === x ? y : x;
    values[keep] = e.choices.map((c, i) => values[c][i]);
    groups[keep] = groups[keep].concat(groups[drop]).sort((a, b) => a - b);
    for (const k of groups[keep]) target[k] = keep;
    delete values[drop];
    delete groups[drop];
  }
  const excluded = new Set(
    apart.flatMap(([a, b]) => [
      target[a] + "-" + target[b],
      target[b] + "-" + target[a],
    ]),
  );
  function status(p) {
    const a = target[p[0]],
      b = target[p[1]];
    return a === b
      ? "merge"
      : excluded.has(a + "-" + b)
        ? "separate"
        : later.has(id(p))
          ? "defer"
          : "pending";
  }
  return { target, values, groups, status, history };
}
function init(data) {
  run = data;
  search = "";
  searching = false;
  tab = "pending";
  active = null;
  state = replay();
  if (!run.result.pairs.some((p) => state.status(p) === "pending"))
    tab = run.result.pairs.some((p) => state.status(p) === "defer")
      ? "defer"
      : "done";
  render();
}
function render() {
  const pairs = run.result.pairs,
    left = pairs.filter((p) => state.status(p) === "pending").length;
  const later = pairs.filter((p) => state.status(p) === "defer").length,
    done = pairs.length - left - later;
  $("nav").innerHTML =
    `<div class="brand"><img src="mark.svg" alt="">RecordMatch</div><div class="divider"></div>
   ${btn("files", icon("FileSpreadsheet") + "<span>" + esc(run.name) + "</span>" + icon("ChevronDown"), "filename", "Select file")}
   <div class="pill hide-sm">${run.id ? "Local file" : "Sample data"}</div><div class="spacer"></div>
   ${btn("help", icon("CircleHelp") + "<span>How it works</span>", "ghost", "How it works")}
   ${LOCAL ? btn("import", icon("Upload") + "<span>Import CSV</span>", "ghost", "Import CSV") : btn("reset", icon("RotateCcw") + "<span>Reset demo</span>", "ghost", "Reset demo")}`;
  $("intro").innerHTML =
    `<div><h1>Review matches</h1><p>${run.data.rows.length.toLocaleString()} records <span aria-hidden="true"> &nbsp;·&nbsp; </span> ${pairs.length.toLocaleString()} suggested pairs</p></div>
  <div class="tools">${btn("undo", icon("Undo2") + "<span>Undo</span>", "ghost", "Undo last action", !state.history.length)}
  ${btn("export", icon("Download") + "Export<span class='hide-sm'>results</span>", "primary")}</div>`;
  $("filters").innerHTML =
    `<div class="row"><h2>Review queue</h2><span class="counter">${done} of ${pairs.length} done</span></div>
  <div class="track"><i style="width:${(100 * done) / (pairs.length || 1)}%"></i></div>
  <div class="tabs">${[
    ["pending", "Open", left],
    ["defer", "Later", later],
    ["done", "Done", done],
  ]
    .map(([v, l, n]) => btn("tab:" + v, l + " " + n, tab === v ? "active" : ""))
    .join("")}
  ${btn("search", icon("Search"), "", "Search pairs")}</div>
  ${searching ? '<input type="search" id="search" aria-label="Filter records" placeholder="Search names or fields" value="' + esc(search) + '">' : ""}`;
  $("foot").innerHTML =
    `<div>${icon("ShieldCheck")} &nbsp;${run.id ? "Local review · Files expire after 24 hours" : "Sample replay · Invented contacts only"}</div>${btn("help", "Model details " + icon("ArrowUpRight"), "ghost")}`;
  renderQueue();
}
function renderQueue() {
  const term = search.trim().toLowerCase();
  shown = run.result.pairs.filter((p) => {
    const status = state.status(p);
    return (
      (tab === "done"
        ? ["separate", "merge"].includes(status)
        : status === tab) &&
      (!term ||
        [p[0], p[1]].some((n) =>
          raw(n).some((v) => v.toLowerCase().includes(term)),
        ))
    );
  });
  current = shown.find((p) => id(p) === active) || shown[0];
  active = current ? id(current) : null;
  const idx = shown.indexOf(current),
    start = Math.max(0, Math.floor(idx / 80) * 80);
  $("list").innerHTML =
    (start ? btn("prev", "Previous page", "wide") : "") +
      shown
        .slice(start, start + 80)
        .map(([a, b, s, exact], i) => {
          const p = shown[start + i],
            badge =
              tab === "done"
                ? labels[state.status(p)]
                : exact
                  ? "Exact"
                  : pct(s);
          return btn(
            "pair:" + id(p),
            `<span class="num">${String(start + i + 1).padStart(2, "0")}</span>
    <div><b>${esc(display(raw(a)))}</b><small>${esc(display(raw(b)))}</small></div>
    <span class="spacer"></span><span class="metric ${exact ? "pending" : ""}">${badge}</span>${icon("ChevronRight")}`,
            "pair" + (current === p ? " selected" : ""),
          );
        })
        .join("") +
      (start + 80 < shown.length ? btn("nextpage", "Next page", "wide") : "") ||
    '<div class="empty">No pairs in this view</div>';
  const selected = $("list").querySelector(".selected");
  if (selected) {
    const list = $("list"),
      cr = selected.getBoundingClientRect(),
      box = list.getBoundingClientRect();
    if (cr.bottom > box.bottom || cr.top < box.top)
      list.scrollTop += cr.top - box.top - 8;
    if (cr.right > box.right || cr.left < box.left)
      list.scrollLeft += cr.left - box.left - 8;
  }
  panel();
}
function person(n, row, side) {
  const name = display(row);
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => Array.from(w)[0])
    .join("")
    .toUpperCase();
  return `<div class="avatarline"><span class="avatar ${side}">${esc(initials)}</span><div><b>${esc(name)}</b><small>Row ${n}${state.groups[n]?.length > 1 ? " · group of " + state.groups[n].length : ""}</small></div></div>`;
}
function panel() {
  if (!current) {
    $("panel").innerHTML =
      `<div class="empty">${icon("CircleCheck")}<h2>${search ? "No results" : tab === "pending" ? "Queue cleared" : "No pairs here"}</h2>
    <p>${search ? "Try another name or clear the filter." : "Only confirmed merges change the exported file."}</p>
    ${search ? btn("search", "Clear search") : btn("tab:pending", "Open queue")} ${btn("export", "Export results", "primary")}</div>`;
    return;
  }
  const [a, b, s, exact] = current,
    i = shown.indexOf(current);
  const done = tab === "done",
    x = done ? a : state.target[a],
    y = done ? b : state.target[b];
  const l = done ? raw(a) : state.values[x],
    r = done ? raw(b) : state.values[y];
  const fieldIds = [
    ...run.data.column_ids,
    ...run.data.headers
      .map((_, k) => k)
      .filter((k) => !run.data.column_ids.includes(k)),
  ];
  const diffs = fieldIds.filter((k) => l[k] !== r[k]);
  const group =
    !done && (state.groups[x].length > 1 || state.groups[y].length > 1);
  const keyIds = fieldIds.slice(0, 2);
  const warning = group
    ? "This pair involves a previous merge. Check all source rows in the preview. The score refers to the original pair."
    : exact
      ? "All original fields match. Check the rows before merging."
      : keyIds.some((k) => !l[k] || !r[k])
        ? "A name is missing. Check the other fields before deciding."
        : same(l[keyIds[0]], r[keyIds[1]]) && same(l[keyIds[1]], r[keyIds[0]])
          ? "The given name and surname appear to be reversed. Check which order to keep."
          : !same(l[keyIds[0]], r[keyIds[0]]) &&
              fieldIds.slice(2, 6).every((k) => l[k] && same(l[k], r[k]))
            ? "Different given names at the same address. These could be two people in one household."
            : "Check highlighted differences before merging. A high score can still be wrong.";
  $("panel").innerHTML =
    `<div class="topbar"><div class="cluster"><h2>Compare records</h2><span class="state">${labels[state.status(current)]}</span></div>
  <div class="cluster"><small>${i + 1} / ${shown.length}</small>${btn("prev", icon("ChevronLeft"), "square", "Previous pair", !i)}${btn("next", icon("ChevronRight"), "square", "Next pair", i === shown.length - 1)}</div></div>
  <div class="sheet"><div class="compare head">
  ${btn("help", "<strong>" + pct(s) + "</strong><small>ML score " + icon("Info") + "</small>", "score", "About this model score")}
  ${person(x, l, "")}<span class="mid na">${icon("ArrowLeftRight")}</span>${person(y, r, "peach")}</div>
  ${fieldIds
    .map((k, j) => {
      const diff = diffs.includes(k),
        blank = !l[k] && !r[k];
      const cell = (v) =>
        '<div class="cell"><span class="' +
        (diff ? "changed" : "") +
        '">' +
        (v ? esc(v) : "Empty") +
        "</span></div>";
      return `<div class="compare"><div class="flabel">${esc(fields[j] || run.data.headers[k])}</div>${cell(l[k])}
    <span class="mid ${diff ? "diff" : blank ? "na" : "good"}" aria-label="${diff ? "Different" : blank ? "Missing" : "Same"}">${icon(diff ? "ArrowLeftRight" : blank ? "Ellipsis" : "Check")}</span>${cell(r[k])}</div>`;
    })
    .join("")}
  <div class="hint ${exact ? "good" : ""}">${icon(exact ? "CircleCheck" : "TriangleAlert")}<div>${warning}</div></div></div>
  <div class="actions">${
    done
      ? "<small>Original pair · " + labels[state.status(current)] + "</small>"
      : (tab === "defer"
          ? btn("next", icon("Clock3") + "Next", "ghost")
          : btn("defer", icon("Clock3") + "Decide later", "ghost")) +
        '<div class="spacer"></div>' +
        btn("separate", icon("Split") + "Keep separate") +
        btn("preview", icon("GitMerge") + "Review merge", "primary")
  }</div>`;
}
function preview() {
  const [a, b] = current,
    x = state.target[a],
    y = state.target[b];
  const members = state.groups[x].concat(state.groups[y]).sort((a, b) => a - b);
  const options = (k) =>
    [x, y]
      .map(
        (n) =>
          `<option value="${n}">Row ${n}${k == null ? "" : " · " + esc(state.values[n][k] || "Empty")}</option>`,
      )
      .join("");
  modal(
    "Review merge",
    `<p>Combine rows ${members.join(", ")} into one record. Choose which values to keep.</p>
  ${members.length > 2 ? "<details open><summary>Original rows</summary>" + members.map((n) => '<p style="overflow-wrap:anywhere">' + n + " · " + esc(raw(n).join(" / ")) + "</p>").join("") + "</details>" : ""}
  <label class="choice"><b>Surviving row</b><select id="keep">${options()}</select></label>
  ${run.data.headers.map((h, k) => `<label class="choice"><span>${esc(h)}</span><select class="source">${options(k)}</select></label>`).join("")}
  <div class="actions">${btn("close", "Cancel")}<span class="spacer"></span>${btn("confirm", "Confirm merge", "primary")}</div>`,
  );
  $("keep").onchange = () =>
    document
      .querySelectorAll(".source")
      .forEach((el) => (el.value = $("keep").value));
}
async function decide(action) {
  let e = { action, revision: run.revision, request_id: key() };
  if (action !== "undo") {
    const [a, b] = current;
    Object.assign(e, { a, b });
    if (action === "merge") {
      const x = state.target[a],
        y = state.target[b];
      Object.assign(e, {
        keep: +$("keep").value,
        choices: [...document.querySelectorAll(".source")].map(
          (el) => +el.value,
        ),
        confirm: state.groups[x].concat(state.groups[y]).sort((a, b) => a - b),
      });
    }
  }
  if (run.id)
    await api("runs/" + run.id + "/decisions", {
      method: "POST",
      body: JSON.stringify(e),
    });
  $("modal").close();
  run.events.push(e);
  run.revision++;
  state = replay();
  if (!run.id)
    sessionStorage.setItem("rm-" + run.name, JSON.stringify(run.events));
  if (action === "undo") {
    const prior = run.events
      .slice(0, -1)
      .reduce((h, v) => {
        if (v.action === "undo") h.pop();
        else h.push(v);
        return h;
      }, [])
      .pop();
    active = prior.a + "-" + prior.b;
    tab = state.status([prior.a, prior.b]) === "defer" ? "defer" : "pending";
  }
  render();
  notice(
    {
      merge: "Merge saved",
      separate: "Records kept separate",
      defer: "Moved to Later",
      undo: "Last decision undone",
    }[action],
  );
}
function sample(i = 0, reset = false) {
  sessionStorage.removeItem("rm-local");
  const data = structuredClone(SAMPLES[i]);
  sessionStorage.setItem("rm-sample", i);
  if (reset) sessionStorage.removeItem("rm-" + data.name);
  data.events = JSON.parse(sessionStorage.getItem("rm-" + data.name) || "[]");
  data.revision = data.events.length;
  $("modal").close();
  init(data);
}
async function files() {
  const recent = LOCAL ? await (await api("runs")).json() : [];
  modal(
    "Choose a dataset",
    `<p>Try a sample with precomputed scores. The people and addresses are invented.</p>
  ${SAMPLES.map((s, i) => btn("sample:" + i, icon("FileSpreadsheet") + s.name + " · " + s.data.rows.length + " rows", "wide")).join("")}
  ${LOCAL ? btn("import", icon("Upload") + "Import CSV", "primary wide") : ""}
  ${recent.length ? "<p>Local files · Deleted automatically after 24 hours while the app runs.</p>" : ""}
  ${recent.map((r) => '<div class="recent">' + btn("open:" + r.id, esc(r.name) + " · " + esc(r.status), "wide") + btn("delete:" + r.id, icon("Trash2"), "square", "Delete local import") + "</div>").join("")}`,
  );
}
async function openJob(job) {
  modal("Analyzing file", "<p>Checking candidate pairs on your computer…</p>");
  for (;;) {
    const data = await (await api("runs/" + job)).json();
    if (!$("modal").open) return;
    if (data.status === "failed") throw Error(data.error);
    if (data.status === "complete") {
      sessionStorage.setItem("rm-local", job);
      $("modal").close();
      init(data);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
}
function headersOf(text) {
  let quoted = false,
    buf = "",
    headers = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        buf += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && c === ",") {
      headers.push(buf);
      buf = "";
    } else if (!quoted && (c === "\n" || c === "\r")) break;
    else buf += c;
    if (headers.length > 64 || buf.length > 100)
      throw Error("Use up to 64 headers of at most 100 characters.");
  }
  return [...headers, buf];
}
let file;
function upload() {
  if (!LOCAL) return;
  file = null;
  modal(
    "Import CSV",
    `<p>Choose a UTF-8 CSV with up to 5,000 rows and 5 MB. Data stays on this computer. Local imports expire after 24 hours.</p>
    <input type="file" id="file" accept=".csv,text/csv" aria-label="Choose CSV"><div id="mapping"></div>`,
  );
  $("file").onchange = async () => {
    try {
      $("mapping").innerHTML = "";
      $("problem").textContent = "";
      file = $("file").files[0];
      if (!file) return;
      if (file.size > 5000000) throw Error("The file exceeds 5 MB.");
      const headers = headersOf(
        new TextDecoder("utf-8", { fatal: true }).decode(
          await file.arrayBuffer(),
        ),
      );
      if (headers.length < 6)
        throw Error("Choose a CSV with six matching columns.");
      $("mapping").innerHTML =
        fields
          .map(
            (
              name,
              i,
            ) => `<label class="choice">${name}<select class="mapping"><option value="">Choose column</option>
       ${headers.map((h, k) => `<option value="${k}" ${h.trim().toLowerCase() === columns[i] ? "selected" : ""}>${esc(h)}</option>`).join("")}</select></label>`,
          )
          .join("") + btn("analyze", "Find matches", "primary wide");
    } catch (e) {
      notice(e.message);
    }
  };
}
async function analyze() {
  const ids = Array.from(document.querySelectorAll(".mapping"), (el) =>
    el.value === "" ? -1 : +el.value,
  );
  if (ids.includes(-1) || new Set(ids).size !== 6)
    throw Error("Choose six distinct columns.");
  const data = await (
    await api("imports", {
      method: "POST",
      body: file,
      headers: {
        "X-Columns": JSON.stringify(ids),
        "Idempotency-Key": key(),
        "X-Filename": encodeURIComponent(file.name),
      },
    })
  ).json();
  file = null;
  await openJob(data.id);
}
function exportView() {
  const n = Object.keys(state.values).length;
  const pending = run.result.pairs.filter((p) =>
    ["defer", "pending"].includes(state.status(p)),
  ).length;
  modal(
    "Export results",
    `<p>Only confirmed merges affect your export. Unresolved suggestions stay unmerged.</p>
  <div class="choice">Original records<b>${run.data.rows.length}</b></div>
  <div class="choice">Rows combined into others<b>${run.data.rows.length - n}</b></div>
  <div class="choice">Unresolved pairs<b>${pending}</b></div>
  <div class="choice"><b>Output records</b><b>${n}</b></div>
  <p>${run.id ? "Includes cleaned CSV, pending pairs, source mapping and audit history. Formula-like values are prefixed with an apostrophe." : "The sample export includes the cleaned CSV with your decisions applied."}</p>
  ${btn("download", icon("Download") + (run.id ? "Download ZIP" : "Download CSV"), "primary wide")}`,
  );
}
async function download() {
  const blob = run.id
    ? await (
        await api("runs/" + run.id + "/exports?revision=" + run.revision, {
          method: "POST",
        })
      ).blob()
    : new Blob(
        [
          "\ufeff" +
            [run.data.headers, ...Object.values(state.values)]
              .map((row) =>
                row.map((v) => '"' + v.replaceAll('"', '""') + '"').join(","),
              )
              .join("\r\n") +
            "\r\n",
        ],
        { type: "text/csv" },
      );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = run.id ? "recordmatch.zip" : "cleaned.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  $("modal").close();
}
async function handle(cmd) {
  const [kind, v] = cmd.split(":");
  switch (kind) {
    case "pair":
      active = v;
      renderQueue();
      break;
    case "next":
    case "prev":
    case "nextpage": {
      const i = shown.indexOf(current);
      active = id(
        shown[
          kind === "prev"
            ? i - 1
            : kind === "nextpage"
              ? 80 * (Math.floor(i / 80) + 1)
              : i + 1
        ] || shown[0],
      );
      renderQueue();
      break;
    }
    case "tab":
      tab = v;
      active = null;
      search = "";
      searching = false;
      render();
      break;
    case "help":
      modal(
        "How RecordMatch works",
        `<p>Review each suggestion, keep distinct people separate or preview a merge. Use Later to revisit a pair. Undo reverses your last decision.</p>
    <h3>Why scores can be wrong</h3><p>The logistic regression model compares names and address fields. Shared addresses can inflate a score. The percentage is a model output, not a verified probability of identity.</p>
    <h3>Try the household example</h3><p>Mina Tan and Tan Mina represent one person. Mei Tan lives at the same address. Merge only the first two and keep Mei separate.</p>
    <p>${run.result.compared.toLocaleString()} candidate comparisons · ${esc(run.result.model)} · 0.50 threshold</p>
    ${btn("sample:1", "Open household example", "primary wide")}`,
      );
      break;
    case "search":
      searching = !searching;
      search = "";
      render();
      if (searching) $("search").focus();
      break;
    case "close":
      $("modal").close();
      break;
    case "import":
      upload();
      break;
    case "analyze":
      await analyze();
      break;
    case "files":
      await files();
      break;
    case "open":
      await openJob(v);
      break;
    case "delete":
      modal(
        "Delete local file?",
        "<p>Remove this import and all local decisions. Any copies already downloaded will remain.</p>" +
          btn("remove:" + v, "Delete file", "primary wide"),
      );
      break;
    case "remove":
      await api("imports/" + v, { method: "DELETE" });
      if (run.id === v) sample();
      await files();
      break;
    case "sample":
      sample(+v);
      break;
    case "reset":
      modal(
        "Reset this sample?",
        "<p>Clear all decisions on this sample and start over.</p>" +
          btn("restart", "Reset sample", "primary wide"),
      );
      break;
    case "restart":
      sample(+sessionStorage.getItem("rm-sample"), true);
      break;
    case "undo":
    case "separate":
    case "defer":
      await decide(kind);
      break;
    case "preview":
      preview();
      break;
    case "confirm":
      await decide("merge");
      break;
    case "export":
      exportView();
      break;
    case "download":
      await download();
      break;
  }
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-cmd]");
  if (!b || locked) return;
  locked = true;
  try {
    await handle(b.dataset.cmd);
  } catch (error) {
    notice(error.message);
  } finally {
    locked = false;
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "search") {
    search = e.target.value;
    renderQueue();
  }
});
const last = LOCAL && sessionStorage.getItem("rm-local");
sample(+sessionStorage.getItem("rm-sample") || 0);
if (last) openJob(last).catch((e) => notice(e.message));
