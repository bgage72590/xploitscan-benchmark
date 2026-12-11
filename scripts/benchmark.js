#!/usr/bin/env node
/**
 * XploitScan detection quality benchmark.
 *
 * Runs the scanner against every labeled sample in test-fixtures/
 * and computes precision / recall / F1 — overall and per-rule. Labels come from
 * each fixture's expected.json:
 *   - `expectedFindings[]` — rule IDs that MUST fire (with file + inclusive line range)
 *   - `mustNotFire[]`      — rule IDs that MUST NOT fire anywhere in the fixture
 *
 * Counting rules:
 *   TP = a finding on a `vulnerable` fixture whose (rule, file, line) matches an
 *        entry in the fixture's `expectedFindings[]`.
 *   FN = an `expectedFindings[]` entry with no matching finding.
 *   FP = a forbidden-rule hit: a finding for a rule listed in `mustNotFire[]`.
 *        The key stays `fp`. It is not the public precision.
 *   cleanExtra = findings on a clean fixture whose rule is neither expected
 *        nor forbidden. Totals below count them before the publish strip.
 *        Public precision is the dated review constant, not microPrecision.
 *   Under --strict (and --update-baseline, which is strict), each rule's
 *   cleanExtra count must be within benchmark-clean-caps.json. A missing or
 *   invalid cap file fails closed. A rule with no key has cap 0. Raise a cap
 *   by editing that file in the same PR and saying why. No env override.
 *
 * Output: writes benchmark-results.json at repo root + prints a terminal table.
 * Exit code 0 on success, non-zero only on runner error (not on weak scores).
 */

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const FIXTURES_DIR = path.join(ROOT, "test-fixtures");
const RESULTS_PATH = path.join(ROOT, "benchmark-results.json");
const HISTORY_PATH = path.join(ROOT, "benchmark-history.json");
// The accumulated trend lives with the published benchmark JSON; CI commits
// it back to main, so we read the prior entries from there and append.
const PUBLISHED_HISTORY_PATH = path.join(
  ROOT,
  "packages/web/public/benchmark/benchmark-history.json",
);
const MAX_HISTORY = 90;

const {
  runCustomRules, freeRules,
  scanEntropy, buildProjectContext} = require("xploitscan-shared-rules");
// Free rules always; the 193 paid rules from packages/pro-rules here, or with
// a paid API key from the public benchmark repo (see lib/rule-sets.js). Both
// sets are scored and published.
const { loadPaidRules } = require("./lib/rule-sets.js");

// Nov 3, 2026 hand review, updated Nov 4 for the rule fixes in #1044.
// fp 99 is the 132 group-A false positives minus the 33 group-A rows that
// fix removed. Not a new hand review. 339 clean extras = 99 group A + 240 group C.
// cleanFixtures 292 = 286 at the review plus 6 safe fixtures added in #1044.
// cleanFixturesNoFP 238 = 224 at the review, plus those 6 (each has zero
// extras), plus 8 fixtures whose group-A hits were all in the 33 removed
// rows and which now have no remaining group-A hit (7 with zero extras, and
// VC221, whose only remaining extra is VC008, all group C in that review).
// Public precision uses this constant. Recall and publishedF1 use it with live recall.
const REVIEWED_PRECISION = {
  tp: 626,
  fp: 99,
  cleanFixtures: 292,
  cleanFixturesNoFP: 238,
  asOf: "2026-11-04",
  source: "nov3-hand-review-minus-33-group-a-removed-in-1044",
};

// The config analyzer still lives in packages/api and hasn't been ported to
// shared-rules yet. Once it is, add it here. For now the benchmark exercises
// the two biggest surfaces: the 206 custom regex rules + the Shannon-entropy
// secret scanner.

function walkFiles(dir, acc = [], root = dir) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      walkFiles(full, acc, root);
    } else if (name !== "expected.json") {
      // Scan every file in the fixture except its label manifest. Lets
      // fixtures include .json / .tf / .yml / Dockerfile / etc. as the
      // code-under-test without the walker silently dropping them.
      acc.push({
        path: path.relative(root, full),
        content: fs.readFileSync(full, "utf8"),
      });
    }
  }
  return acc;
}

function loadFixtures() {
  const categories = ["vulnerable", "clean"];
  const fixtures = [];
  for (const category of categories) {
    const categoryDir = path.join(FIXTURES_DIR, category);
    if (!fs.existsSync(categoryDir)) continue;
    for (const name of fs.readdirSync(categoryDir).sort()) {
      const fxDir = path.join(categoryDir, name);
      const expectedPath = path.join(fxDir, "expected.json");
      if (!fs.existsSync(expectedPath)) continue;
      const expected = JSON.parse(fs.readFileSync(expectedPath, "utf8"));
      const files = walkFiles(fxDir);
      fixtures.push({ category, name, dir: fxDir, expected, files });
    }
  }
  return fixtures;
}

// `extraRules`: [] scores the 30 free rules (runCustomRules always runs them);
// the paid rules on top score the full catalogue.
function scanFixture(fixture, extraRules) {
  const findings = [];
  // Cross-file context, as the CLI builds it. Read from disk rather than from
  // fixture.files because the fixture loader keeps only scannable source
  // extensions, and supabase/config.toml is configuration rather than code.
  // Without this, a fixture whose verdict depends on another file scores as a
  // miss here while passing the regression suite — which is exactly what
  // happened to VC003-supabase-verify-jwt-off before this change.
  let projectContext;
  try {
    const configPath = path.join(fixture.dir, "supabase", "config.toml");
    if (fs.existsSync(configPath)) {
      projectContext = buildProjectContext([
        { path: "supabase/config.toml", content: fs.readFileSync(configPath, "utf8") },
      ]);
    }
  } catch { /* context is an optimisation; never fail a benchmark over it */ }
  for (const file of fixture.files) {
    const fileFindings = runCustomRules(file.content, file.path, [], "pro", extraRules, projectContext);
    findings.push(...fileFindings);
  }
  // Entropy scanner runs over the whole fixture at once (it doesn't need
  // to be called per-file). Its findings are counted against mustNotFire
  // on clean fixtures.
  findings.push(...scanEntropy(fixture.files));
  return findings;
}

// The free set is whatever the public package ships, not a copied list.
const FREE_RULE_IDS = new Set(freeRules.map((r) => r.id));

function findingMatchesExpected(finding, exp) {
  if (finding.rule !== exp.rule) return false;
  // expected file is a basename; matched file may have directories prepended.
  const expectedFile = exp.file;
  const matches =
    finding.file === expectedFile ||
    finding.file.endsWith("/" + expectedFile) ||
    finding.file.endsWith("\\" + expectedFile);
  if (!matches) return false;
  const [lo, hi] = exp.lineRange || [1, 9999];
  return finding.line >= lo && finding.line <= hi;
}

function evaluateFixture(fixture, findings) {
  const result = {
    fixture: fixture.category + "/" + fixture.name,
    category: fixture.category,
    expected: fixture.expected.expectedFindings || [],
    mustNotFire: fixture.expected.mustNotFire || [],
    tp: [], // { rule, file, line }
    fp: [], // { rule, file, line }  (rule was in mustNotFire)
    fn: [], // { rule, file, lineRange, knownGap? }  (no finding for an expected entry)
  };

  // TP: expected entries with a matching finding.
  for (const exp of result.expected) {
    const hit = findings.find(f => findingMatchesExpected(f, exp));
    if (hit) {
      result.tp.push({ rule: hit.rule, file: hit.file, line: hit.line });
    } else {
      // knownGap propagates — the benchmark still counts the miss but tags
      // it so the CI regression gate can ignore documented gaps and only
      // fail on genuine regressions.
      result.fn.push({
        rule: exp.rule,
        file: exp.file,
        lineRange: exp.lineRange,
        ...(exp.knownGap ? { knownGap: true } : {}),
      });
    }
  }

  // FP: findings for any rule in mustNotFire.
  const forbidden = new Set(result.mustNotFire);
  result.cleanExtra = [];
  const expectedRules = new Set(result.expected.map((exp) => exp.rule));
  for (const f of findings) {
    if (forbidden.has(f.rule)) {
      result.fp.push({ rule: f.rule, file: f.file, line: f.line, severity: f.severity });
    } else if (fixture.category === "clean" && !expectedRules.has(f.rule)) {
      result.cleanExtra.push({ rule: f.rule, file: f.file, line: f.line, severity: f.severity });
    }
  }

  return result;
}

function aggregate(perFixtureResults) {
  const perRule = new Map(); // ruleId -> { tp, fp, fn, knownGapFn }
  const ensure = (id) => {
    if (!perRule.has(id)) perRule.set(id, { tp: 0, fp: 0, fn: 0, knownGapFn: 0 });
    return perRule.get(id);
  };
  let cleanExtra = 0;
  let cleanFixtures = 0;
  let cleanFixturesWithExtra = 0;
  for (const r of perFixtureResults) {
    for (const t of r.tp) ensure(t.rule).tp++;
    for (const f of r.fp) ensure(f.rule).fp++;
    for (const f of r.fn) {
      const slot = ensure(f.rule);
      slot.fn++;
      if (f.knownGap) slot.knownGapFn++;
    }
    if (r.category === "clean") {
      cleanFixtures += 1;
      const extras = Array.isArray(r.cleanExtra) ? r.cleanExtra.length : 0;
      cleanExtra += extras;
      if (extras > 0) cleanFixturesWithExtra += 1;
    }
  }

  const rules = [];
  let totalTP = 0, totalFP = 0, totalFN = 0;
  for (const [id, c] of [...perRule.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const precision = c.tp + c.fp === 0 ? null : c.tp / (c.tp + c.fp);
    const recall = c.tp + c.fn === 0 ? null : c.tp / (c.tp + c.fn);
    const f1 =
      precision !== null && recall !== null && precision + recall > 0
        ? (2 * precision * recall) / (precision + recall)
        : null;
    // "Enforced" F1 excludes knownGap FNs — documented pending gaps aren't
    // regressions. The CI gate compares this metric across runs so adding
    // a knownGap fixture to an existing rule doesn't register as a drop.
    const enforcedFn = c.fn - c.knownGapFn;
    const enforcedRecall = c.tp + enforcedFn === 0 ? null : c.tp / (c.tp + enforcedFn);
    const enforcedF1 =
      precision !== null && enforcedRecall !== null && precision + enforcedRecall > 0
        ? (2 * precision * enforcedRecall) / (precision + enforcedRecall)
        : null;
    rules.push({
      rule: id,
      tp: c.tp,
      fp: c.fp,
      fn: c.fn,
      knownGapFn: c.knownGapFn,
      precision,
      recall,
      f1,
      enforcedF1,
    });
    totalTP += c.tp;
    totalFP += c.fp;
    totalFN += c.fn;
  }

  // Micro-averaged metrics (treat every ground-truth entry equally).
  const microPrecision = totalTP + totalFP === 0 ? null : totalTP / (totalTP + totalFP);
  const microRecall = totalTP + totalFN === 0 ? null : totalTP / (totalTP + totalFN);
  const microF1 =
    microPrecision !== null && microRecall !== null && microPrecision + microRecall > 0
      ? (2 * microPrecision * microRecall) / (microPrecision + microRecall)
      : null;

  // Macro-averaged F1 (average F1 across rules that have ground truth).
  const ruleF1s = rules.map(r => r.f1).filter(f => f !== null);
  const macroF1 = ruleF1s.length > 0 ? ruleF1s.reduce((a, b) => a + b, 0) / ruleF1s.length : null;

  const reviewedRatio = REVIEWED_PRECISION.tp / (REVIEWED_PRECISION.tp + REVIEWED_PRECISION.fp);
  const publishedF1 =
    microRecall !== null && reviewedRatio + microRecall > 0
      ? (2 * reviewedRatio * microRecall) / (reviewedRatio + microRecall)
      : null;

  return {
    totals: {
      tp: totalTP,
      fp: totalFP,
      fn: totalFN,
      cleanExtra,
      cleanFixtures,
      cleanFixturesWithExtra,
      reviewedPrecision: REVIEWED_PRECISION,
      publishedF1,
      microPrecision,
      microRecall,
      microF1,
      macroF1,
    },
    rules,
  };
}

function formatPct(x) {
  if (x === null || x === undefined) return "n/a";
  return (x * 100).toFixed(1) + "%";
}

// The reviewed-precision constant is a frozen hand review. Recall stays live,
// so a later corpus change would publish a mixed-period F1. Warn, and do not
// fail CI: a failing gate here is the #869 class of bug.
function warnReviewedPrecisionDrift(totals, paidRulesLoaded = true) {
  if (!totals) return;
  const drifts = [];
  if (totals.tp !== REVIEWED_PRECISION.tp) {
    drifts.push("tp " + totals.tp + " != reviewed tp " + REVIEWED_PRECISION.tp);
  }
  if (totals.cleanFixtures !== REVIEWED_PRECISION.cleanFixtures) {
    drifts.push(
      "clean fixtures " +
        totals.cleanFixtures +
        " != reviewed clean fixtures " +
        REVIEWED_PRECISION.cleanFixtures,
    );
  }
  if (drifts.length === 0) return;
  if (!paidRulesLoaded) {
    console.warn(
      "Free-plan run (30 rules): the reviewed precision on xploitscan.com/benchmark is for all 223 rules and is not recomputed here.",
    );
    return;
  }
  console.warn(
    "Reviewed precision constant is out of date with this run (" +
      drifts.join("; ") +
      "). The published F1 still uses the constant. This does not fail CI.",
  );
}

function printReport(summary, perFixtureResults, paidRulesLoaded = true) {
  const { totals, rules } = summary;
  console.log("");
  console.log("XploitScan Detection Benchmark — " + perFixtureResults.length + " fixtures");
  console.log("==============================================================================");
  console.log("TP: " + totals.tp + "   FP (forbidden-rule hits): " + totals.fp + "   FN: " + totals.fn);
  console.log(
    `cleanExtra: ${totals.cleanExtra}   cleanFixtures: ${totals.cleanFixtures}   cleanFixturesWithExtra: ${totals.cleanFixturesWithExtra}   ${paidRulesLoaded ? "publishedF1" : "F1 using the 223-rule reviewed precision (not a published figure)"}: ${formatPct(totals.publishedF1)}`,
  );
  console.log(
    "Micro P vs. fixture labels (not the reviewed precision): " + formatPct(totals.microPrecision) +
    "   Micro R: " + formatPct(totals.microRecall) +
    "   Micro F1: " + formatPct(totals.microF1) +
    "   Macro F1: " + formatPct(totals.macroF1),
  );
  console.log("");
  console.log("Per-rule scores (rules with at least one ground-truth entry):");
  console.log("  Rule     TP  FP  FN   Label P.   Recall    F1");
  for (const r of rules) {
    console.log(
      "  " + r.rule.padEnd(7) +
      "  " + String(r.tp).padStart(2) +
      "  " + String(r.fp).padStart(2) +
      "  " + String(r.fn).padStart(2) +
      "    " + formatPct(r.precision).padStart(8) +
      "  " + formatPct(r.recall).padStart(7) +
      "  " + formatPct(r.f1).padStart(7),
    );
  }

  const weakFixtures = perFixtureResults.filter(r => r.fn.length > 0 || r.fp.length > 0);
  if (weakFixtures.length > 0) {
    console.log("");
    console.log("Fixtures with ground-truth misses (showing up to 10):");
    for (const r of weakFixtures.slice(0, 10)) {
      const issues = [];
      for (const fn of r.fn) issues.push("FN " + fn.rule);
      for (const fp of r.fp) issues.push("FP " + fp.rule);
      console.log("  " + r.fixture + "  — " + issues.join(", "));
    }
  }
}

const BASELINE_PATH = path.join(ROOT, "benchmark-baseline.strict.json");
const CAPS_PATH = path.join(ROOT, "benchmark-clean-caps.json");
const CAPS_FILE = "benchmark-clean-caps.json";
const CAP_RULE_KEY = /^VC\d{3}$/;

function mixedBody(length, salt) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; out.length < length; i++) out += alphabet[(i * 7 + salt) % alphabet.length];
  return out;
}

function strictTotals(perFixtureResults) {
  const perRule = new Map();
  const ensure = (id) => {
    if (!perRule.has(id)) perRule.set(id, { tp: 0, fp: 0, fn: 0 });
    return perRule.get(id);
  };
  for (const row of perFixtureResults) {
    for (const t of row.tp) ensure(t.rule).tp++;
    for (const f of row.fp) ensure(f.rule).fp++;
    for (const f of row.cleanExtra || []) ensure(f.rule).fp++;
    for (const f of row.fn) {
      if (f.knownGap) continue;
      ensure(f.rule).fn++;
    }
  }
  let tp = 0;
  let fp = 0;
  let fn = 0;
  const rules = {};
  for (const [id, c] of [...perRule.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    rules[id] = c;
    tp += c.tp;
    fp += c.fp;
    fn += c.fn;
  }
  const precision = tp + fp === 0 ? null : tp / (tp + fp);
  const recall = tp + fn === 0 ? null : tp / (tp + fn);
  const f1 =
    precision !== null && recall !== null && precision + recall > 0
      ? (2 * precision * recall) / (precision + recall)
      : null;
  return { rules, tp, fp, fn, f1 };
}

function noiseProbe(extraRules) {
  const files = [
    ["src/contest.ts", "export function add(a, b) { return a + b }\n"],
    ["src/latest/config.ts", "export const port = 1\n"],
    ["src/attestation.ts", "export const label = 'ok'\n"],
    ["app/testimonials.tsx", "export function T() { return null }\n"],
    ["src/protest/x.py", "def add(a, b):\n    return a + b\n"],
    ["lib/fastest.go", "package lib\nfunc Add(a, b int) int { return a + b }\n"],
  ];
  const counts = {};
  for (const [file, content] of files) {
    const found = runCustomRules(content, file, [], "pro", extraRules);
    counts[file] = found.filter((f) => f.severity === "critical" || f.severity === "high" || f.severity === "medium").length;
  }
  return counts;
}

function severityProbe() {
  const { isUngradedFinding } = require("xploitscan-shared-rules");
  const live = ["sk", "live"].join("_") + "_" + mixedBody(24, 3);
  const soft = "password: " + JSON.stringify(["acct", mixedBody(16, 23)].join("-"));
  const liveText = "const api_key = " + JSON.stringify(live);
  const liveHit = runCustomRules(liveText, "__tests__/live.ts", [], "free", []).find((f) => f.rule === "VC001");
  const softHit = runCustomRules(soft, "__tests__/soft.ts", [], "free", []).find((f) => f.rule === "VC001");
  const problems = [];
  if (!liveHit || liveHit.severity !== "critical" || liveHit.testFile || isUngradedFinding(liveHit)) {
    problems.push("live-in-test");
  }
  if (!softHit || softHit.severity !== "low" || softHit.testFile !== true || !isUngradedFinding(softHit)) {
    problems.push("non-live-in-test");
  }
  return problems;
}

function writeSummary(lines) {
  if (!process.env.GITHUB_STEP_SUMMARY) return;
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
}

function compareStrict(baseline, totals, noise, severity, uncovered) {
  const lines = [
    "### Strict baseline diff",
    "",
    "| rule | case | severity | baseline fp | head fp | baseline tp | head tp |",
    "|---|---|---|---|---|---|---|",
  ];
  const failures = [];
  const ids = new Set([...Object.keys(baseline.rules || {}), ...Object.keys(totals.rules || {})]);
  for (const id of [...ids].sort()) {
    const oldR = baseline.rules?.[id] || { tp: 0, fp: 0, fn: 0 };
    const newR = totals.rules[id] || { tp: 0, fp: 0, fn: 0 };
    if (newR.tp < oldR.tp || newR.fp > oldR.fp) {
      failures.push(id + " tp " + oldR.tp + "->" + newR.tp + " fp " + oldR.fp + "->" + newR.fp);
    }
    if (newR.tp !== oldR.tp || newR.fp !== oldR.fp || newR.fn !== oldR.fn) {
      lines.push("| " + id + " | fixture | counts-only | " + oldR.fp + " | " + newR.fp + " | " + oldR.tp + " | " + newR.tp + " |");
    }
  }
  for (const [file, count] of Object.entries(noise || {})) {
    const before = baseline.noise?.[file] ?? 0;
    if (count > before) {
      failures.push("noise " + file + " " + before + "->" + count);
      lines.push("| noise | " + file + " | counts-only | " + before + " | " + count + " |  |  |");
    }
  }
  if (severity.length) failures.push("severity " + severity.join(","));
  if (typeof baseline.f1 === "number" && typeof totals.f1 === "number" && baseline.f1 - totals.f1 > 0.02) {
    failures.push("f1 " + baseline.f1 + "->" + totals.f1);
  }
  lines.push("", "Uncovered rules (warn only): " + uncovered + " (lock cited 52).");
  lines.push("Severity assertions: " + (severity.length ? "failed" : "enabled, passed") + ".");
  return { failures, lines };
}

function loadCleanCaps(filePath = CAPS_PATH) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, "utf8");
  } catch (err) {
    const code = err && err.code;
    if (code === "ENOENT") {
      throw new Error('Missing benchmark-clean-caps.json: a missing cap file is not "no caps".');
    }
    throw new Error("benchmark-clean-caps.json could not be read (" + (code || err.message) + ")");
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(CAPS_FILE + " is not valid JSON");
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(CAPS_FILE + " must be a JSON object");
  }
  const caps = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (key === "_comment") {
      if (typeof value !== "string") throw new Error(CAPS_FILE + " _comment must be a string");
      continue;
    }
    if (!CAP_RULE_KEY.test(key)) {
      throw new Error(CAPS_FILE + " key " + JSON.stringify(key) + " does not match ^VC\\d{3}$");
    }
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
      throw new Error(CAPS_FILE + " cap for " + key + " must be a non-negative integer");
    }
    caps[key] = value;
  }
  return caps;
}

function countCleanHits(perFixtureResults) {
  const counts = {};
  for (const row of perFixtureResults) {
    for (const hit of row.cleanExtra || []) {
      counts[hit.rule] = (counts[hit.rule] || 0) + 1;
    }
  }
  return counts;
}

function cleanCapFailures(counts, caps) {
  const failures = [];
  const ids = new Set([...Object.keys(counts), ...Object.keys(caps)]);
  for (const id of [...ids].sort()) {
    const hits = counts[id] || 0;
    if (!Object.hasOwn(caps, id)) {
      if (hits > 0) {
        const noun = hits === 1 ? "hit" : "hits";
        failures.push(id + ": " + hits + " " + noun + " in clean fixtures, rule not in " + CAPS_FILE + ", cap 0");
      }
      continue;
    }
    if (hits > caps[id]) {
      const noun = hits === 1 ? "hit" : "hits";
      failures.push(
        "Clean-hit cap exceeded for " + id + ": " + hits + " " + noun + " in clean fixtures, cap " + caps[id] +
        " (" + CAPS_FILE + "). To raise a cap on purpose, edit that file in the same PR and say why.",
      );
    }
  }
  return failures;
}

function enforceCleanCaps(perFixtureResults, filePath = CAPS_PATH) {
  return cleanCapFailures(countCleanHits(perFixtureResults), loadCleanCaps(filePath));
}

function exitOnCleanCapFailure(perFixtureResults, filePath = CAPS_PATH) {
  let failures;
  try {
    failures = enforceCleanCaps(perFixtureResults, filePath);
  } catch (err) {
    console.error(err.message || String(err));
    process.exit(1);
  }
  if (failures.length) {
    console.error("Clean-hit caps failed:\n" + failures.join("\n"));
    process.exit(1);
  }
}

function wantsStrict(argv = process.argv) {
  return argv.includes("--strict") || argv.includes("--update-baseline");
}

function runStrict(perFixtureResults, extraRules, updateBaseline) {
  exitOnCleanCapFailure(perFixtureResults);
  const totals = strictTotals(perFixtureResults);
  const noise = noiseProbe(extraRules);
  const severity = severityProbe();
  const paidIds = new Set(extraRules.map((rule) => rule.id));
  const seen = new Set(Object.keys(totals.rules));
  let uncovered = 0;
  for (const id of paidIds) if (!seen.has(id)) uncovered++;
  const snapshot = {
    f1: totals.f1,
    tp: totals.tp,
    fp: totals.fp,
    fn: totals.fn,
    rules: totals.rules,
    noise,
    uncoveredWarn: uncovered,
  };
  let compared = null;
  if (fs.existsSync(BASELINE_PATH)) {
    const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, "utf8"));
    compared = compareStrict(baseline, totals, noise, severity, uncovered);
  }
  if (updateBaseline) {
    if (compared) writeSummary(compared.lines);
    fs.writeFileSync(BASELINE_PATH, JSON.stringify(snapshot, null, 2) + "\n");
    console.log("Wrote " + path.relative(ROOT, BASELINE_PATH));
    return;
  }
  if (!compared) {
    console.error("Missing " + path.relative(ROOT, BASELINE_PATH));
    process.exit(1);
  }
  writeSummary(compared.lines);
  console.log(compared.lines.join("\n"));
  if (compared.failures.length) {
    console.error("Strict gate failed: " + compared.failures.join("; "));
    process.exit(1);
  }
  console.log("Strict gate passed. F1 " + (totals.f1 == null ? "n/a" : (totals.f1 * 100).toFixed(2) + "%"));
}

async function main() {
  const updateBaseline = process.argv.includes("--update-baseline");
  const strict = wantsStrict();
  const fixtures = loadFixtures();
  if (fixtures.length === 0) {
    console.error("No fixtures found under " + FIXTURES_DIR);
    process.exit(1);
  }

  const paid = await loadPaidRules();
  const score = (extraRules) => fixtures.map((fx) => evaluateFixture(fx, scanFixture(fx, extraRules)));

  // Free plan: the 30 public rules against the same labels, so its recall is
  // what a free user actually catches on this corpus.
  const freeResults = score([]);
  const summaryFree = aggregate(freeResults);
  // Full catalogue when the paid rules are available. `summary` and
  // `fixtures` keep meaning "everything we ran" — the site reads them.
  const perFixtureResults = paid ? score(paid.rules) : freeResults;
  const summary = paid ? aggregate(perFixtureResults) : summaryFree;

  const output = {
    generatedAt: new Date().toISOString(),
    corpusSize: fixtures.length,
    ruleSet: paid ? "all" : "free",
    ruleCounts: { free: FREE_RULE_IDS.size, paid: paid ? paid.rules.length : 0 },
    fixtures: perFixtureResults,
    summary,
    summaryFree,
  };

  fs.writeFileSync(RESULTS_PATH, JSON.stringify(output, null, 2) + "\n");
  console.log("Wrote " + path.relative(ROOT, RESULTS_PATH));

  updateHistory(output);

  if (!paid) {
    console.log("Paid rules not available (set XPLOITSCAN_API_KEY to a paid plan's key to score all 223). Scored the 30 free rules.");
  }
  printReport(summary, perFixtureResults, Boolean(paid));
  warnReviewedPrecisionDrift(summary.totals, Boolean(paid));
  if (strict) runStrict(perFixtureResults, paid ? paid.rules : [], updateBaseline);
  const f = summaryFree.totals;
  const pct = (x) => (x == null ? "n/a" : (x * 100).toFixed(1) + "%");
  console.log(`\nFree plan (${FREE_RULE_IDS.size} rules): TP ${f.tp}  FP ${f.fp}  FN ${f.fn}  precision vs. fixture labels ${pct(f.microPrecision)} (not the reviewed precision on xploitscan.com/benchmark)  recall ${pct(f.microRecall)}`);
}

// Append this run's headline numbers to the trend history (one entry per
// calendar day; same-day reruns replace). Reads the prior history from the
// published copy so the series accumulates across CI runs.
function updateHistory(output) {
  let history = [];
  for (const p of [PUBLISHED_HISTORY_PATH, HISTORY_PATH]) {
    try {
      const parsed = JSON.parse(fs.readFileSync(p, "utf8"));
      if (Array.isArray(parsed)) {
        history = parsed;
        break;
      }
    } catch {
      // no prior history at this path — try the next
    }
  }

  const t = output.summary.totals;
  const date = output.generatedAt.slice(0, 10); // YYYY-MM-DD
  const entry = {
    date,
    generatedAt: output.generatedAt,
    corpusSize: output.corpusSize,
    tp: t.tp,
    fp: t.fp,
    fn: t.fn,
    precision: t.microPrecision,
    recall: t.microRecall,
    f1: t.microF1,
  };

  const idx = history.findIndex((h) => h.date === date);
  if (idx >= 0) history[idx] = entry;
  else history.push(entry);
  history.sort((a, b) => (a.generatedAt < b.generatedAt ? -1 : 1));
  if (history.length > MAX_HISTORY) history = history.slice(history.length - MAX_HISTORY);

  fs.writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2) + "\n");
  console.log(
    "Wrote " + path.relative(ROOT, HISTORY_PATH) + " (" + history.length + " entries)",
  );
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = {
  compareStrict,
  writeSummary,
  severityProbe,
  aggregate,
  REVIEWED_PRECISION,
  warnReviewedPrecisionDrift,
  loadCleanCaps,
  countCleanHits,
  cleanCapFailures,
  enforceCleanCaps,
  exitOnCleanCapFailure,
  wantsStrict,
};
