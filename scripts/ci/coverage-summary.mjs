#!/usr/bin/env node
/**
 * Appends a Jest coverage table (coverage-summary.json) to the GitHub run summary.
 * Usage: node scripts/ci/coverage-summary.mjs <coverage-summary.json> [title]
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

const [file, title = 'Coverage'] = process.argv.slice(2);
if (!file || !existsSync(file)) {
    console.log(`No coverage file at ${file}; skipping.`);
    process.exit(0);
}

const { total } = JSON.parse(readFileSync(file, 'utf8'));
const rows = ['lines', 'statements', 'functions', 'branches']
    .map((k) => `| ${k} | ${total[k].pct}% | ${total[k].covered}/${total[k].total} |`);
const md = [`### ${title}`, '| Metric | % | Covered |', '|---|---|---|', ...rows, ''].join('\n');

if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
console.log(md);
