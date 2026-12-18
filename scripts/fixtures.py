"""Generate the public examples only from two explicitly named invented datasets."""

from dataclasses import asdict
from pathlib import Path
import json
from recordmatch.importer import parse
from recordmatch.scoring import analyze

fixtures = []
for file in ("contacts.csv", "household.csv"):
    data = parse((Path("examples") / file).read_bytes())
    result = analyze(data)
    result["pairs"].sort(key=lambda pair: pair[0:2])
    fixtures.append(
        dict(name=file, data=asdict(data), result=result, revision=0, events=[])
    )
Path("web/samples.js").write_text(
    "const SAMPLES = " + json.dumps(fixtures, indent=2) + ";\n"
)
