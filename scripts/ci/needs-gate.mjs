#!/usr/bin/env node
/**
 * Gate job helper: reads the `needs` context (JSON in env NEEDS_JSON), writes a
 * result table to the GitHub run summary, and exits 1 unless every job succeeded.
 * Usage: NEEDS_JSON='${{ toJSON(needs) }}' node scripts/ci/needs-gate.mjs "<title>"
 */
import { appendFileSync } from 'node:fs';

const title = process.argv[2] || 'Result';
const needs = JSON.parse(process.env.NEEDS_JSON || '{}');
const icon = (r) => (r === 'success' ? '✅' : r === 'skipped' ? '⏭️' : '❌');

const entries = Object.entries(needs);
const md = [
    `### ${title}`,
    '| Job | Result |',
    '|---|---|',
    ...entries.map(([job, { result }]) => `| ${job} | ${icon(result)} ${result} |`),
    ''
].join('\n');

if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
console.log(md);

const failed = entries.filter(([, { result }]) => result !== 'success').map(([job]) => job);
if (failed.length) {
    console.error(`Not successful: ${failed.join(', ')}`);
    process.exit(1);
}
