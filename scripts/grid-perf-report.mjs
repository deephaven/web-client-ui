#!/usr/bin/env node
// @ts-check
/**
 * Turns the results written by tests/grid-perf into a markdown report.
 *
 * Usage:
 *   node scripts/grid-perf-report.mjs [results-file]
 *
 * Set PERF_BENCHMARK_OUTCOME to the benchmark step's outcome to flag partial
 * results from a failed run.
 *
 * The heading carries an overall status: red when any benchmark averages below
 * its target FPS, yellow when any averages less than WARN_TARGET_RATIO times
 * its target or the run was incomplete, green otherwise.
 *
 * Writes the report to stdout, to test-results/grid-perf-report.md, and to
 * $GITHUB_STEP_SUMMARY when running in a GitHub action.
 */
/* eslint-disable no-console */
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);
const resultsPath = path.resolve(
  rootDir,
  process.argv[2] ??
    process.env.PERF_RESULTS_FILE ??
    'test-results/grid-perf-results.jsonl'
);
const reportPath = path.join(rootDir, 'test-results', 'grid-perf-report.md');

if (!existsSync(resultsPath)) {
  console.error(`No benchmark results found at ${resultsPath}`);
  process.exit(1);
}

/**
 * @typedef {{
 *   name: string;
 *   minFps: number;
 *   fps: number;
 *   avgFrameTime: number;
 *   minFrameTime: number;
 *   maxFrameTime: number;
 *   frameCount: number;
 *   droppedFrames: number;
 *   stalledFrames: number;
 * }} PerfResult
 */

/** @type {Map<string, PerfResult>} */
const results = new Map();

readFileSync(resultsPath, 'utf8')
  .split('\n')
  .filter(line => line.trim() !== '')
  // Retries append a second result for the same benchmark, keep the last one
  .forEach(line => {
    const result = JSON.parse(line);
    results.set(result.name, result);
  });

if (results.size === 0) {
  console.error(`No benchmark results found in ${resultsPath}`);
  process.exit(1);
}

/**
 * @param {number} count
 * @param {number} total
 * @returns {string} The count as a percentage of the total
 */
const percent = (count, total) =>
  total === 0 ? '0.0%' : `${((count / total) * 100).toFixed(1)}%`;

/**
 * Benchmarks that meet their target by less than this factor are still flagged.
 * Targets differ by workload, so a fixed FPS cutoff would always flag the
 * heaviest benchmarks.
 */
const WARN_TARGET_RATIO = 1.75;

/** @typedef {'pass' | 'warn' | 'fail'} Status */

/** @type {Record<Status, { icon: string; label: string }>} */
const STATUSES = {
  pass: { icon: '🟢', label: 'OK' },
  warn: { icon: '🟡', label: 'Near target' },
  fail: { icon: '🔴', label: '**Below target**' },
};

/**
 * @param {PerfResult} result
 * @returns {Status}
 */
function getStatus(result) {
  if (result.fps < result.minFps) return 'fail';
  if (result.fps < result.minFps * WARN_TARGET_RATIO) return 'warn';
  return 'pass';
}

/** @type {Record<Status, number>} */
const counts = { pass: 0, warn: 0, fail: 0 };

const rows = [...results.values()].map(result => {
  const status = getStatus(result);
  counts[status] += 1;
  return [
    result.name,
    result.fps.toFixed(1),
    String(result.minFps),
    `${STATUSES[status].icon} ${STATUSES[status].label}`,
    result.avgFrameTime.toFixed(2),
    result.maxFrameTime.toFixed(2),
    `${result.droppedFrames} (${percent(
      result.droppedFrames,
      result.frameCount
    )})`,
    `${result.stalledFrames} (${percent(
      result.stalledFrames,
      result.frameCount
    )})`,
  ].join(' | ');
});

const benchmarkOutcome = process.env.PERF_BENCHMARK_OUTCOME;
const isIncomplete =
  benchmarkOutcome != null &&
  benchmarkOutcome !== '' &&
  benchmarkOutcome !== 'success';
const incompleteWarning = isIncomplete
  ? `> [!WARNING]
> The benchmark run did not succeed (outcome: \`${benchmarkOutcome}\`), so these results are incomplete.

`
  : '';

/** @type {Status} */
let overallStatus = 'pass';
if (counts.fail > 0) {
  overallStatus = 'fail';
} else if (counts.warn > 0 || isIncomplete) {
  // Partial results can't vouch for the benchmarks that never reported
  overallStatus = 'warn';
}

// The blank line after the summary is required for the table to render as markdown
const report = `### ${STATUSES[overallStatus].icon} Grid scroll performance

${incompleteWarning}${results.size} benchmark${
  results.size === 1 ? '' : 's'
}: ${counts.pass} OK, ${counts.warn} near target, ${counts.fail} below target.

<details>
<summary>Benchmark results</summary>

| Benchmark | Avg FPS | Target FPS | Result | Avg frame (ms) | Max frame (ms) | Dropped (>33ms) | Stalled (>=500ms) |
| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: |
${rows.map(row => `| ${row} |`).join('\n')}

A benchmark is near target when it averages less than ${WARN_TARGET_RATIO}× its target FPS. FPS on shared CI runners is noisy, so treat these numbers as a trend rather than a pass/fail gate.

</details>
`;

console.log(report);

mkdirSync(path.dirname(reportPath), { recursive: true });
writeFileSync(reportPath, report);

if (process.env.GITHUB_STEP_SUMMARY != null) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
}
