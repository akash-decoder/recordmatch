// Shared by the browser worker, the score explanation and Node parity checks.
"use strict";
const Engine = (() => {
  function normalize(value) {
    return Array.from(
      value.normalize("NFKC"),
      (c) => FOLD[c] ?? c.toLowerCase(),
    )
      .join("")
      .replace(/[\p{White_Space}\u001c-\u001f]+/gu, " ")
      .replace(/^ | $/g, "");
  }

  function parse(text) {
    if (text.includes("\0"))
      throw Error("Choose a UTF-8 text file, not binary data.");
    const rows = [];
    let row = [],
      value = "",
      open = false,
      closed = false,
      start = 0;
    function cell() {
      if (row.length >= 64) throw Error("Use at most 64 columns.");
      row.push(value);
      value = "";
      closed = false;
    }
    function finish() {
      cell();
      if (rows.length && rows[0].length !== row.length)
        throw Error(
          "Wrong number of columns in record " +
            (rows.length + 1) +
            ", counting the header.",
        );
      if (rows.length > 5000) throw Error("Limit each file to 5,000 records.");
      rows.push(row);
      row = [];
    }
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (open) {
        if (c === '"') {
          if (text[i + 1] === '"') {
            value += '"';
            i++;
          } else {
            open = false;
            closed = true;
          }
        } else value += c;
      } else if (c === ",") cell();
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        finish();
        start = i + 1;
      } else if (closed)
        throw Error(
          "Unexpected character after a quoted field in record " +
            (rows.length + 1) +
            ".",
        );
      else if (c === '"' && !value) open = true;
      else value += c;
      if (value.length > 4096) throw Error("A cell exceeds 4,096 characters.");
    }
    if (open) throw Error("Unclosed quotation mark in CSV.");
    if (start < text.length) finish();
    const headers = rows.shift() || [];
    if (!headers.length || headers.some((h) => !normalize(h) || h.length > 100))
      throw Error("Use nonempty column names of up to 100 characters.");
    if (new Set(headers.map(normalize)).size !== headers.length)
      throw Error("Give every column a unique header.");
    if (!rows.length) throw Error("The file has no records.");
    return { headers, rows };
  }

  function grams(text) {
    const v = Array.from("^" + text + "$"),
      set = new Set();
    for (let i = 1; i < v.length; i++) set.add(v[i - 1] + v[i]);
    return set;
  }
  function dice(a, b) {
    let n = 0;
    for (const g of a) if (b.has(g)) n++;
    return (2 * n) / (a.size + b.size);
  }
  function prepare(values) {
    const r = values.map(normalize);
    if (r.some((v) => Array.from(v).length > 256))
      throw Error("Matching fields are limited to 256 characters.");
    return { r, street: r[3].replaceAll(" ", ""), grams: [] };
  }
  function features(a, b) {
    const result = [];
    for (let i = 0; i < 6; i++) {
      const left = a.r[i],
        right = b.r[i],
        both = Boolean(left && right);
      result.push(+(both && left === right), +!both);
      if (i !== 2 && i !== 5)
        result.push(
          both
            ? dice((a.grams[i] ??= grams(left)), (b.grams[i] ??= grams(right)))
            : 0,
        );
    }
    result.push(
      +(!!a.r[0] && !!a.r[1] && a.r[0] === b.r[1] && a.r[1] === b.r[0]),
      +(!!a.street && a.street === b.street),
    );
    return result;
  }
  function explain(left, right) {
    const xs = features(prepare(left), prepare(right));
    const contributions = xs.map((x, i) => x * WEIGHTS.weights[i]);
    const total = contributions.reduce((a, b) => a + b, 0) + WEIGHTS.intercept;
    return { contributions, score: 1 / (1 + Math.exp(-total)) };
  }

  function analyze(data, notify = () => {}) {
    const { rows, column_ids: ids } = data,
      n = rows.length,
      exactOnly = ids.length === 0;
    if (
      !exactOnly &&
      (ids.length !== 6 ||
        new Set(ids).size !== 6 ||
        ids.some(
          (i) => !Number.isInteger(i) || i < 0 || i >= data.headers.length,
        ))
    )
      throw Error("Choose six distinct matching fields.");
    const prepared = exactOnly
      ? []
      : rows.map((row) => prepare(ids.map((i) => row[i])));
    const pool = new Set(),
      exact = new Set();
    function block(key, isExact = false) {
      const seen = new Map();
      for (let j = 0; j < n; j++) {
        const parts = key(j);
        if (!parts || (!isExact && !parts.every(Boolean))) continue;
        const k = JSON.stringify(parts);
        if (!seen.has(k)) seen.set(k, []);
        const group = seen.get(k);
        for (const i of group) {
          const code = i * n + j;
          pool.add(code);
          if (isExact) exact.add(code);
          if (pool.size > 250000 || exact.size > 10000)
            throw Error(
              "Too many similar rows. Split your file into smaller groups.",
            );
        }
        group.push(j);
      }
    }
    block(
      (j) =>
        (
          exactOnly
            ? rows[j].some((s) => s.trim())
            : prepared[j].r.some(Boolean)
        )
          ? rows[j]
          : null,
      true,
    );
    if (!exactOnly) {
      for (const cols of [[1], [5], [3], [0, 4], [0, 2], [2, 4]])
        block((j) => cols.map((i) => prepared[j].r[i]));
      block((j) => [prepared[j].street]);
      block((j) => prepared[j].r.slice(0, 2).sort());
    }
    const pairs = [];
    let count = 0;
    for (const code of pool) {
      const i = Math.floor(code / n),
        j = code % n,
        literal = exact.has(code);
      let score = null;
      if (!exactOnly) {
        const vector = features(prepared[i], prepared[j]);
        const logit =
          WEIGHTS.intercept +
          vector.reduce((s, v, k) => s + WEIGHTS.weights[k] * v, 0);
        score = 1 / (1 + Math.exp(-logit));
      }
      if (literal || score >= 0.5)
        pairs.push([
          i + 1,
          j + 1,
          score === null ? null : +score.toFixed(8),
          literal,
        ]);
      if (pairs.length > 10000)
        throw Error("More than 10,000 suggestions. Choose a smaller file.");
      if (++count % 4096 === 0) notify(count, pool.size);
    }
    pairs.sort(
      (a, b) => b[3] - a[3] || b[2] - a[2] || a[0] - b[0] || a[1] - b[1],
    );
    return {
      pairs,
      compared: pool.size,
      model: exactOnly ? "exact-only" : WEIGHTS.version,
    };
  }
  return { parse, analyze, normalize, explain };
})();
