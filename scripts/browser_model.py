"""Generate the browser scorer's immutable data from the Python model."""

import json
from pathlib import Path
from recordmatch.scoring import MODEL

# JavaScript lowercasing does not implement full Unicode case folding.
fold = {
    chr(i): chr(i).casefold()
    for i in range(0x110000)
    if chr(i).casefold() != chr(i).lower()
}
Path("web/weights.js").write_text(
    "// Generated with python -m scripts.browser_model\n"
    + "const WEIGHTS = "
    + json.dumps(MODEL, indent=2)
    + ";\n"
    + "const FOLD = "
    + json.dumps(fold)
    + ";\n"
)
