# XploitScan Detection Benchmark

The full, reproducible benchmark behind the numbers on
[xploitscan.com/benchmark](https://xploitscan.com/benchmark): a labeled fixture
corpus, a held-out third-party corpus, and the exact runner scripts used to
score [XploitScan](https://xploitscan.com). It also includes scripts to run
[Semgrep](https://semgrep.dev) and [Bearer](https://github.com/bearer/bearer)
on the same fixtures. Those runs are not a like-for-like comparison: the main-corpus fixtures were written alongside XploitScan's rules, Semgrep and Bearer ran their free, no-account rule sets, and any Semgrep or Bearer finding on a clean fixture counts as a false positive, which is stricter than how XploitScan is scored. Don't read them as a ranking of the tools.

This repo is updated by hand from the XploitScan monorepo; there is no automatic update schedule. The date of the last update is the date of the latest commit here. The fixtures here are the same files the published scores of the Nov 4, 2026 run were generated from, and the scripts use the same scoring logic (only printed labels and comments have changed).

> ⚠️ **The fixture corpus is intentionally vulnerable code.** It exists to test
> security scanners. Never deploy it, never copy patterns from it into real
> projects.

## What's here

| Path | What it is |
|---|---|
| `test-fixtures/vulnerable/` | 357 labeled vulnerable fixtures (part of the main corpus of the Nov 4, 2026 run: 357 vulnerable + 292 clean), each with an `expected.json` declaring which rules must fire, where |
| `test-fixtures/clean/` | 292 labeled clean fixtures (part of the main corpus of the Nov 4, 2026 run), with `mustNotFire` labels — the false-positive gate |
| `test-fixtures/held-out/` | The third-party set: real vulnerabilities excerpted from third-party projects (OWASP NodeGoat, Juice Shop, DVNA, …) that no XploitScan rule author wrote, with hint comments stripped. See [`NOTICE.md`](test-fixtures/held-out/NOTICE.md) for per-fixture attribution |
| `scripts/benchmark.js` | Scores XploitScan on the main corpus → recall, label-based precision and F1, overall and per rule |
| `scripts/semgrep-benchmark.js` | Scores Semgrep on the main corpus (pinned community rulesets, listed in the script) |
| `scripts/bearer-benchmark.js` | Scores Bearer on the main corpus (default SAST profile) |
| `scripts/benchmark-heldout.js` | Scores XploitScan on the held-out corpus |
| `scripts/benchmark-heldout-thirdparty.js` | Scores Semgrep or Bearer on the held-out corpus |

## Free rules and the full catalogue

XploitScan has 223 rules. The 30 free-plan rules ship in the public
[`xploitscan-shared-rules`](https://www.npmjs.com/package/xploitscan-shared-rules)
package, so anyone can reproduce the free-plan numbers. The other 193 are
available to paid plans: set `XPLOITSCAN_API_KEY` to a paid plan's API key
(xploitscan.com → Settings → API Keys) and the scripts download them the same
way the CLI does and score all 223. A run with a paid key prints both sets; a run without one prints the free set.

## Reproduce the scores

```sh
git clone https://github.com/bgage72590/xploitscan-benchmark
cd xploitscan-benchmark
npm install

# XploitScan — main corpus (precision/recall/F1) and held-out corpus.
# Free rules only:
node scripts/benchmark.js
node scripts/benchmark-heldout.js
# All 223 rules (paid plan's API key):
XPLOITSCAN_API_KEY=xpls_... node scripts/benchmark.js
XPLOITSCAN_API_KEY=xpls_... node scripts/benchmark-heldout.js

# Run Semgrep on the same fixtures (requires `pip install semgrep`)
node scripts/semgrep-benchmark.js
node scripts/benchmark-heldout-thirdparty.js semgrep

# Run Bearer on the same fixtures (requires the `bearer` CLI on PATH)
node scripts/bearer-benchmark.js
node scripts/benchmark-heldout-thirdparty.js bearer
```

## What you can reproduce without paying

With no API key, a fresh clone reproduces the published free-plan (30-rule) scores on the main corpus and on the held-out corpus. The Semgrep runs can also be rerun without a key. Scoring all 223 rules, including the published recall for all 223 rules, needs a paid plan's API key. The published precision comes from a hand review (Nov 3, 2026, updated Nov 4, 2026), so no script recomputes it, with or without a key. Only the pinned `xploitscan-shared-rules` version reproduces the published free-plan figures exactly.

The XploitScan rules come from the published
[`xploitscan-shared-rules`](https://www.npmjs.com/package/xploitscan-shared-rules)
npm package, which holds the 30 free rules that the CLI, web scanner, and API also run. This repo
pins the **exact** `xploitscan-shared-rules` version the published scores were generated with
(currently `2.4.24`, from the Nov 4, 2026 run), so a fresh clone reproduces those
numbers rather than whatever happens to be latest that day. The pin is updated by hand when this repo is updated; it does not change automatically when a new rule version ships. The live page
at [xploitscan.com/benchmark](https://xploitscan.com/benchmark) shows the currently published scores. The pin covers the 30 free rules only. With a paid key, the scripts download the paid rules that xploitscan.com serves today, not the Nov 4, 2026 versions, so a 223-rule run can differ from the published figures.

To score against a different engine version, override the pin:

```sh
npm install xploitscan-shared-rules@latest
```

## Methodology (short version)

How the published scores on [xploitscan.com/benchmark](https://xploitscan.com/benchmark) are defined (this file states no scores):

- **Precision** is from a hand review of the unexpected findings on clean fixtures, done Nov 3, 2026 and updated Nov 4, 2026 for that day's rule fixes. It is the published precision for all 223 rules. It is not the ratio of forbidden-rule hits, and it is not the "Micro P" or "precision" figure that `scripts/benchmark.js` prints.
- **Recall** is true positives divided by true positives plus false negatives, computed on every benchmark run. On the site, the published recall is shown together with the reviewed precision above.
- **F1** (shown on the site as "Reviewed F1") is the harmonic mean of that reviewed precision and that recall, 2PR/(P+R).

- **Main corpus** — self-authored, labeled fixtures. XploitScan's rules were
  developed against this corpus, so its scores here measure regression, not
  generalization, which is why the held-out set exists.
- **Held-out corpus** — the generalization test. Excerpts of real vulnerable code
  from public third-party projects that no XploitScan rule author wrote, with
  hint comments stripped so no scanner can key on them. A fixture counts as
  detected if the scanner reports the labeled *vulnerability class* inside the
  fixture (for XploitScan: one of the expected rule IDs fires; for
  Semgrep/Bearer: a finding matching the class keyword map in the runner).
  Detection is scored per vulnerability, not per line.
- **Misses are published.** Fixtures no scanner catches (including XploitScan)
  stay in the corpus and count against the score — see the held-out section of
  the benchmark page.

The full write-up: [xploitscan.com/docs/detection-methodology](https://xploitscan.com/docs/detection-methodology)

## Licensing

- Runner scripts and self-authored fixtures: [MIT](LICENSE).
- Held-out fixtures are excerpts of permissively-licensed third-party projects
  (MIT / Apache-2.0 / ISC) — per-fixture sources and licenses in
  [`test-fixtures/held-out/NOTICE.md`](test-fixtures/held-out/NOTICE.md).

## Filing issues

Think a fixture is mislabeled or a score doesn't reproduce? Open an issue —
benchmark disputes are treated as bugs.
