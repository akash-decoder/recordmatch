# RecordMatch

[Try the sample](https://recordmatch-demo.vercel.app/) · [Watch the 45-second walkthrough](https://raw.githubusercontent.com/akash-decoder/recordmatch/main/docs/walkthrough.mp4) · [Download the source](https://github.com/akash-decoder/recordmatch/archive/refs/heads/main.zip) · [Benchmark results](research/results.json)

**A high match score can join two different people.** RecordMatch compares names and addresses in a CSV and lets a reviewer choose what survives. It keeps the source file intact and records decisions for undo and export.

![Reviewing two different people at the same address](docs/review.png)

## Try the household case

Open **How it works** and select **Open household example**. This is a browser replay with invented contacts and scores precomputed in Python. No account or uploads are involved.

1. Select Mina Tan and Mei Tan. The model scores this pair higher than the actual duplicate because many fields agree. Click **Keep separate**.
2. Review Mina Tan and Tan Mina. Choose **Review merge** and keep row 1. Confirm the preview.
3. Export the CSV. It contains Mina and Mei. Undo the merge to bring back all three rows.

A previous separation blocks conflicting group merges. Every merge requires explicit confirmation of the affected source rows. Sample decisions stay in the browser tab until reset.

## Run your own CSV locally

Use Python 3.12. On Windows, extract the source archive and double-click **start.bat**. Open [the local app](http://127.0.0.1:8080) after startup. The first installation needs internet access. For macOS or Linux, run the following from the project root.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn recordmatch.api:app --host 127.0.0.1 --port 8080 --no-access-log
```

Select **Import CSV**. Upload a UTF-8 comma-separated file and map six distinct columns to given name, surname, street number, street address, suburb and postcode. [Example CSV](examples/contacts.csv). Unmapped columns stay in the records and can be chosen during merge review. Use the file menu to reopen or delete jobs. To print candidate suggestions without any third-party packages, run this command.

```bash
python -m recordmatch examples/household.csv
```

The local ZIP export includes a cleaned CSV, unresolved pairs, an input ID to output row map and a JSON audit log. Row IDs start at 1 after the header. Formula-like cells receive a leading apostrophe on export. For untrusted files, import columns as text in a spreadsheet and inspect before opening. Downloads are independent copies.

## How the model performs

Trained on 1,000 **synthetic** FEBRL 1 records, revised on FEBRL 2, then checked against 5,000 FEBRL 3 records. The table measures pair predictions, not people removed. Scores guide review and have not been calibrated on real customer data.

| Method on FEBRL 3 | True pairs found | False alerts | Recall | Precision | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Exact name and postcode | 1,694 | 0 | 25.91% | 100% | 41.16% |
| Three matching fields | 5,523 | 1 | 84.48% | 99.98% | 91.58% |
| Logistic regression at 0.50 | 6,121 | 47 | 93.62% | 99.24% | 96.35% |

The shortlist reduced 12,497,500 possible comparisons to 56,196 and lost 98 true pairs before scoring. Total misses were 417. In a separate [grouping experiment](research/group_results.json), automatically linking all connected suggestions increased incorrect relationships from 47 to 121. That finding motivated the group preview and exclusion checks.

## Architecture and boundaries

- **recordmatch/** contains CSV validation, Unicode normalization, candidate generation, a logistic regression scorer using numeric JSON weights, reversible decisions, a FastAPI service and a single SQLite worker. Training and inference share the feature code.
- **web/** contains the responsive HTML, CSS and JavaScript UI. Static hosting uses only invented fixtures. The local API enables imports by serving its own runtime configuration. Deploy only this directory as a static site. No build step is required.
- **research/** contains the original study, training code, parameter export and metric snapshots. **tests/** and **scripts/** cover the runtime, model parity, integration and browser workflows.

This is a single-computer application. Run one server process bound to loopback. Private files and decisions reside in an unencrypted SQLite file under the current user's .recordmatch directory. Browser cookies separate workspaces but do not authenticate accounts. Jobs expire after 24 hours and the running worker cleans them up. Clearing cookies loses access. Do not expose this service to the internet or use it for sensitive data. Only the static sample replay is public.

Limits include 5 MB, 5,000 rows, 64 columns, 256 normalized characters per matching field, 250,000 candidates, 10,000 review suggestions and 20 local jobs. Dense groups may need smaller files. Splitting files can miss duplicates across files. Review decisions are scoped to one import. No cross-file matching or continuous retraining is performed.

## Reproduce and test

From the repository root, run the commands below using the same Python environment. Research scripts fetch version-checked synthetic datasets on first use. The browser test starts isolated temporary services and exercises both desktop and mobile.

```bash
python -m pip install -r requirements-dev.txt
python -m playwright install chromium
python -m unittest -v
python -m scripts.browser_test
python -m research.benchmark
python -m research.groups
```

To regenerate the numeric model and demo scores, run `python -m research.package` followed by `python -m scripts.fixtures`. Check the resulting changes and rerun tests before publishing. See the [research notes](research/README.md), [API reference](docs/api.md) and [Lucide icon license](web/LUCIDE-LICENSE.txt).
