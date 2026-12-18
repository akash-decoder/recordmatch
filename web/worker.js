"use strict";
importScripts("weights.js", "engine.js");
let data;
onmessage = async ({ data: request }) => {
  try {
    if (request.file) {
      if (request.file.size > 5000000)
        throw Error("Choose a file of 5 MB or smaller.");
      const bytes = await request.file.arrayBuffer();
      data = Engine.parse(
        new TextDecoder("utf-8", { fatal: true }).decode(bytes),
      );
      postMessage({
        headers: data.headers,
        size: data.rows.length,
        preview: data.rows.slice(0, 3),
      });
    } else {
      data.column_ids = request.ids;
      const result = Engine.analyze(data, (done, count) =>
        postMessage({ done, count }),
      );
      postMessage({ data, result });
    }
  } catch (e) {
    postMessage({
      error:
        e instanceof TypeError
          ? "Save your file as UTF-8 and try again."
          : e.message,
    });
  }
};
