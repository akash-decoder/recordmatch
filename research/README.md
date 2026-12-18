# RecordMatch model evaluation

**Can we catch more duplicate customers without merging different people who live at the same address?** The experiments compare rules and learned models, then measure what happens when one incorrect suggestion connects two groups. The [review app](https://recordmatch-demo.vercel.app/) requires confirmation for every merge.

## What the experiments found

FEBRL 1 supplied 1,000 training records. FEBRL 2 supplied 5,000 development records. We inspected misses there and changed the shortlist and features. FEBRL 3 was the separate check after those changes. Its 5,000 records represent 2,000 original people. A person represented by four rows produces six true pairs, so these counts cannot be read as rows removed.

### Separate check on FEBRL 3

| Method | Correct pairs out of 6,538 | False alerts | Precision | Recall | F1 |
|---|---:|---:|---:|---:|---:|
| Exact given name, surname and postcode | 1,694 | 0 | 100.00% | 25.91% | 41.16% |
| Three or more populated fields agree on shortlisted pairs | 5,523 | 1 | 99.98% | 84.48% | 91.58% |
| Original logistic regression at 0.50 | 5,968 | 50 | 99.17% | 91.28% | 95.06% |
| Revised logistic regression at 0.50 | 6,121 | 47 | 99.24% | 93.62% | 96.35% |
| Revised logistic regression at 0.90 | 5,464 | 0 | 100.00% | 83.57% | 91.05% |

Compared with the three-field rule, the revised model at 0.50 caught 598 more true pairs at the cost of 46 more false alerts. Raising its cutoff to 0.90 removed all observed false alerts on this dataset but missed 657 additional true pairs. At 0.90 the same model still raised three false alerts on FEBRL 2. A high score cannot guarantee a safe merge.

**Grouping risk.** At 0.50, grouping every connected set on FEBRL 3 recovered 305 additional true links and increased incorrect pair relationships from 47 to 121. F1 rose from 96.35% to 98.22% even as more unrelated people became linked. The app checks group membership and previous separations before merging.

### What changed during development

On FEBRL 2, the original shortlist missed 68 true pairs before scoring. Some names were reversed or streets had spaces inside words. Adding rules for these cases, plus street number with given name or suburb, reduced those misses to 23. At 0.50, correct alerts rose from 1,803 to 1,851 while false alerts rose from 74 to 95. The effect on errors differed across the two datasets.

## How the code works

- Normalize Unicode, case and whitespace. Use the given name, surname, street number, street name, suburb and postcode. Never use the record ID as a feature. Its entity key supplies the labels for training and evaluation. Dates of birth and social security IDs are excluded.
- Shortlist pairs sharing a nonblank surname, postcode, street name, or the combination of given name and suburb. The revised version adds the rules described above. On FEBRL 3 this reduced 12,497,500 possible comparisons to 56,196. There were 98 true pairs outside the shortlist. They count as misses.
- Compare each field for exact agreement and missing values. Measure text similarity by overlap of two-character sequences using the Dice coefficient. Add indicators for reversed names and streets equal after deleting spaces. Fit logistic regression on FEBRL 1 candidate pairs.
- Precision measures how many flagged pairs were correct. Recall measures how many true pairs were found, including those lost during shortlisting. F1 is their harmonic mean. The second script simulates grouping by connected components without changing any records.

### Alternative model and domain stress test

[compare.py](compare.py) fits a 100-tree random forest with minimum leaf size 3 and seed 42 using the same FEBRL 1 data and features. At 0.50 on FEBRL 3, its 6,307 true positives and 227 false positives give 96.50% F1. The extra recall comes with more false alerts. This is an exploratory comparison after reviewing FEBRL 3. A new untouched contact dataset is needed to confirm the choice.

The [restaurant package](https://cran.r-project.org/package=restaurant) provides linked business listings and a [reference set](https://cleanzr.r-universe.dev/restaurant/doc/manual.html). The experiment checks the archive digest and reads both tables in memory. The whole business name occupies the first name field. The address supplies street number and street, and the city supplies suburb. Surname and postcode are missing. The contact model flags 879 pairs, including 101 of the 112 labeled links. With 778 false alerts, precision is 11.49% and recall is 90.18%. Shared cities and missing fields make this a poor fit for the contact model.

The [chart data](../web/benchmarks.js) includes counts and metrics for both models at six cutoffs, plus the fixed three-field rule. The script writes aggregates only. Changing a cutoff in the app reads this snapshot.

### Limits and next experiments

All three FEBRL datasets are synthetic and come from the same generator. Some errors may be much easier to distinguish than on real customer lists. Scores have not been calibrated for other populations. The approach assumes separate given names and surnames and has not been tested for Malaysian naming patterns. Frequent keys can create large groups and exhaust memory. The app stops matching once the comparison limit is exceeded.

For the next evaluation, collect a separate, permitted sample with independently labeled pairs. Include shared addresses, common names, name-order changes, missing fields and people who moved. Keep all rows for one person in the same split. Choose thresholds on development data and report errors on unseen people. Measure time spent reviewing, incorrect merges per 1,000 accepted merges and missed duplicate groups. Compare the basic rules and ML at a similar review budget.

## Reproduction

Use the [commands in the project README](../README.md#reproduce-and-test) from the repository root. Dataset files are cached under research/data.

## Sources

- [Tutorial reference](https://youtu.be/_b_7sjDpuC0) and [associated public notebook](https://github.com/Vatshayan/Data-Duplication-Removal-using-Machine-Learning/blob/main/Code___D.ipynb). The public notebook omits the matching implementation. This experiment was written independently.
- [Python Record Linkage Toolkit dataset descriptions](https://recordlinkage.readthedocs.io/en/stable/ref-datasets.html) and [FEBRL CSV files](https://github.com/J535D165/recordlinkage/tree/master/recordlinkage/datasets/febrl).
- [Record Linkage Toolkit deduplication guide](https://recordlinkage.readthedocs.io/en/stable/guides/data_deduplication.html) and [Splink blocking guide](https://github.com/moj-analytical-services/splink/blob/master/docs/topic_guides/blocking/blocking_rules.md) for background on limiting comparisons.
