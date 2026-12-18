// User files are held only in memory by the public app. A saved checkpoint
// stores actions, model version and a file fingerprint, never the source rows.
let file, task, pendingFile, importMode;
function stopImport() {
  task?.terminate();
  task = null;
  file = null;
  pendingFile = null;
}
function upload() {
  stopImport();
  modal(
    "Import CSV",
    `
    <p>${LOCAL ? "Reviews are stored on this computer for 24 hours." : "Your file stays in this tab. Export before leaving, or save a checkpoint and reopen the same CSV later."}</p>
    <label id="dropzone">${icon("FileUp")} <b>Choose a CSV or drop it here</b><small>UTF-8 · Up to 5 MB and 5,000 records</small>
    <input type="file" id="file" accept=".csv,text/csv" aria-label="Choose CSV"></label>
    <div id="mapping"></div>`,
  );

  $("file").onchange = () => readFile($("file").files[0]);
  const zone = $("dropzone");
  zone.ondragover = (e) => {
    e.preventDefault();
    zone.classList.add("over");
  };
  zone.ondragleave = () => zone.classList.remove("over");
  zone.ondrop = (e) => {
    e.preventDefault();
    zone.classList.remove("over");
    readFile(e.dataTransfer.files[0]);
  };
}
function readFile(selected) {
  if (!selected) return;
  stopImport();
  file = selected;
  $("problem").textContent = "";
  $("mapping").innerHTML = "<p>Reading CSV…</p>";
  task = new Worker("worker.js");
  task.onerror = () => {
    notice("The matching worker could not start. Reload and try again.");
    stopImport();
  };
  task.onmessage = ({ data }) => {
    if (data.error) {
      $("mapping").innerHTML = "";
      notice(data.error);
      stopImport();
      return;
    }
    if (data.headers) {
      pendingFile = data;
      const keys = data.headers.map((h) =>
        h.toLowerCase().replaceAll(" ", "_"),
      );
      const contact =
        keys.some((k) =>
          ["first_name", "given_name", "firstname"].includes(k),
        ) &&
        keys.some((k) =>
          ["last_name", "surname", "family_name", "lastname"].includes(k),
        );
      importMode =
        data.headers.length < 6 || (!LOCAL && !contact) ? "exact" : "person";
      mappingForm();
    } else if (data.done) {
      $("mapping").innerHTML =
        `<p>Checking ${data.done.toLocaleString()} of ${data.count.toLocaleString()} pairs…</p><progress value="${data.done}" max="${data.count}"></progress>`;
    } else {
      const item = {
        name: file.name,
        browser: true,
        data: data.data,
        result: data.result,
        events: [],
        revision: 0,
      };
      stopImport();
      $("modal").close();
      init(item);
    }
  };
  task.postMessage({ file });
}
function mappingForm() {
  const { preview, size, headers } = pendingFile;
  const aliases = [
    ["given_name", "first_name", "firstname"],
    ["surname", "last_name", "family_name", "lastname"],
    ["street_number", "house_number"],
    ["address_1", "street_address", "street", "address"],
    ["suburb", "town", "city", "locality"],
    ["postcode", "post_code", "zip", "zip_code", "postal_code"],
  ];
  const exact = importMode === "exact";
  $("mapping").innerHTML =
    `<div class="filemeta"><b>${esc(file.name)}</b> · ${size.toLocaleString()} rows</div>
  <div class="tablewrap"><table><thead><tr>${headers.map((h) => "<th>" + esc(h) + "</th>").join("")}</tr></thead><tbody>${preview.map((row) => "<tr>" + row.map((v) => "<td>" + esc(v.slice(0, 90)) + "</td>").join("") + "</tr>").join("")}</tbody></table></div>
  ${!LOCAL ? `<label class="choice">Match type<select id="mode"><option value="person" ${headers.length < 6 ? "disabled" : ""}>Names and addresses</option><option value="exact" ${exact ? "selected" : ""}>Exact rows only</option></select></label>` : ""}
  ${
    exact
      ? "<p>Compare all column values exactly. Rows with only empty values are excluded from matching. Use this mode for general lists and businesses.</p>"
      : `<small>For people with names and addresses. ${LOCAL ? "" : "Use exact rows for business lists."}</small>` +
        fields
          .map(
            (
              name,
              i,
            ) => `<label class="choice">${name}<select class="mapping"><option value="">Choose column</option>
  ${headers.map((h, k) => `<option value="${k}" ${aliases[i].includes(h.trim().toLowerCase().replaceAll(" ", "_")) ? "selected" : ""}>${esc(h)}</option>`).join("")}</select></label>`,
          )
          .join("")
  }
  ${btn("analyze", "Find matches", "primary wide", "", LOCAL && exact)}`;
  if (LOCAL && exact)
    notice(
      "The local API requires six columns. Use the browser app for exact-only files.",
    );
  if ($("mode"))
    $("mode").onchange = () => {
      importMode = $("mode").value;
      mappingForm();
    };
}
async function analyze() {
  const ids = Array.from(document.querySelectorAll(".mapping"), (el) =>
    el.value === "" ? -1 : +el.value,
  );
  if (importMode !== "exact" && (ids.includes(-1) || new Set(ids).size !== 6))
    throw Error("Choose six distinct columns.");
  if (!LOCAL) {
    $("problem").textContent = "";
    $("mapping").innerHTML = "<p>Finding possible duplicates…</p>";
    task.postMessage({ ids });
    return;
  }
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
  stopImport();
  await openJob(data.id);
}
