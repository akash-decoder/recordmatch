"use strict";
// The charts always use fixed benchmark snapshots, never the visitor's CSV.
function benchmarks() {
  modal(
    "Model benchmarks",
    `
    <p>Explore measured results on labeled data. Changing the cutoff here only changes this chart.</p>
    <div class="settings">
      <label>Dataset<select id="dataset"><option>FEBRL 3</option><option>FEBRL 2</option><option>Restaurants</option></select></label>
      <label>Score cutoff<select id="cutoff">${["0.25", "0.5", "0.75", "0.9", "0.95", "0.99"].map((v) => "<option " + (v === "0.5" ? "selected" : "") + ' value="' + v + '">' + Number(v).toFixed(2) + "</option>").join("")}</select></label>
    </div>
    <div id="charts" aria-live="polite"></div>
    <details class="notes"><summary>Method and limitations</summary><p>Both models learned from 1,000 synthetic FEBRL 1 records. The random forest uses 100 trees. Both models score the same candidate pairs. The fixed rule flags three or more matching nonempty fields. Recall includes true pairs excluded before scoring.</p>
    <p>The restaurant test uses business names, street numbers, streets and cities. Missing surnames and postcodes limit transfer. No customer data was used for training or evaluation.</p>
    <a href="https://github.com/akash-decoder/recordmatch/tree/main/research" rel="noreferrer" target="_blank">Reproduce these results ↗</a></details>`,
  );
  $("modal").classList.add("wide-dialog");
  $("dataset").onchange = $("cutoff").onchange = draw;
  draw();
  function draw() {
    const name = $("dataset").value,
      threshold = $("cutoff").value,
      report = BENCHMARKS[name];
    const rows = Object.entries(report.models).map(([label, data]) => [
      label,
      data[threshold],
    ]);
    rows.push(["Three-field rule", report.rules]);
    const lr = rows[0][1],
      base = report.models["Logistic regression"]["0.5"];
    const diff = (num, what) =>
      num === 0
        ? "the same number of " + what
        : Math.abs(num).toLocaleString() +
          (num > 0 ? " more " : " fewer ") +
          what;
    const direction =
      threshold === "0.5"
        ? "The app uses logistic regression at 0.50 for contacts. Every merge requires a decision."
        : "Compared with 0.50, logistic regression finds " +
          diff(lr.correct - base.correct, "true pairs") +
          " and raises " +
          diff(lr.false_alerts - base.false_alerts, "false alerts") +
          ".";
    const measure = (x) => (x == null ? "N/A" : (x * 100).toFixed(2) + "%");
    $("charts").innerHTML = `
       <p>${name === "Restaurants" ? "Out-of-domain test · real listings" : name === "FEBRL 3" ? "Synthetic holdout" : "Synthetic development data"} · ${report.records.toLocaleString()} records · ${report.true_pairs.toLocaleString()} true pairs</p>
       <div class="bench-table"><table><thead><tr><th>Method</th><th>Precision</th><th>Recall</th><th>F1</th></tr></thead><tbody>
       ${rows.map(([label, r]) => `<tr><th>${label}</th>${["precision", "recall", "f1"].map((k) => `<td>${measure(r[k])}<span class="bar"><i style="width:${100 * (r[k] ?? 0)}%"></i></span></td>`).join("")}</tr>`).join("")}</tbody></table></div>
       <div class="outcomes">${rows.map(([label, r]) => `<div><b>${label}</b><span>${r.correct.toLocaleString()} found</span><span>${r.missed.toLocaleString()} missed</span><span>${r.false_alerts.toLocaleString()} false alerts</span></div>`).join("")}</div>
       <div class="hint ${name === "Restaurants" ? "" : "good"}">${icon("Info")}<div>${name === "Restaurants" ? "The contact model performs poorly on business names. Use exact rows for general lists. " : ""}${direction}</div></div>
       <small>${report.candidates.toLocaleString()} pairs compared · ${report.blocked.toLocaleString()} true pairs excluded before scoring</small>`;
  }
}
function explainPair() {
  const [a, b, score] = current;
  if (score === null) {
    modal(
      "Exact match",
      "<p>Every original cell has the same value on both rows. No model was used. Check that these records are interchangeable before merging.</p>",
    );
    return;
  }
  const inputs = (n) => run.data.column_ids.map((i) => raw(n)[i]);
  const { contributions: c } = Engine.explain(inputs(a), inputs(b));
  const groups = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7],
    [8, 9, 10, 17],
    [11, 12, 13],
    [14, 15],
    [16],
  ];
  const parts = groups
    .map((ids, i) => ({
      label: fields[i] || "Reversed names",
      value: ids.reduce((s, k) => s + c[k], 0),
    }))
    .sort((x, y) => y.value - x.value);
  const total = parts.reduce((s, p) => s + p.value, WEIGHTS.intercept);
  modal(
    "Why this score?",
    `<p>Rows ${a} and ${b} · <b>${pct(score)} model score</b></p>
  <p>These bars show how many points each field added to the model's starting value. A shared address can outweigh a different name.</p>
  <div class="factors">${parts.map((p) => `<div><span>${p.label}</span><span class="bar"><i style="width:${(100 * p.value) / (parts[0].value || 1)}%"></i></span><b>+${p.value.toFixed(2)}</b></div>`).join("")}</div>
  <details class="notes"><summary>Check the calculation</summary><p>Start with ${WEIGHTS.intercept.toFixed(3)}. Adding the unrounded field contributions gives ${total.toFixed(3)} log-odds. Logistic regression converts this to the displayed score. Missing fields can also carry learned weight. This score describes the original rows, even after a group merge.</p></details>
  <p>Use this number to prioritize review. It cannot verify that two people are the same.</p>
  ${btn("metrics", "Compare models", "wide")}`,
  );
}
