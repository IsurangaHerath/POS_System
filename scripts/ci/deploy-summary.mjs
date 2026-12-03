#!/usr/bin/env node
/**
 * Writes the end-of-deploy summary (stage results + URLs) to the run summary.
 * Env: NEEDS_JSON (toJSON(needs)), SHORT_SHA, PROD_URL, STG_URL.
 */
import { appendFileSync } from 'node:fs';

const needs = JSON.parse(process.env.NEEDS_JSON || '{}');
const icon = (r) => ({ success: '✅', failure: '❌', cancelled: '🚫', skipped: '⏭️' }[r] || '❔');
const stages = [
    ['ci-passed', 'Build · Test · Security'],
    ['deploy-staging', 'Deploy staging'],
    ['smoke-staging', 'Smoke test staging'],
    ['deploy-production', 'Deploy production'],
    ['smoke-production', 'Smoke test production'],
    ['rollback-production', 'Automatic rollback'],
    ['release', 'Release tag']
];
const result = (job) => needs[job]?.result || 'skipped';
const live = result('smoke-production') === 'success' && result('rollback-production') !== 'success';

const md = [
    `## ${live ? '🚀 Live in production' : '⚠️ Not released'} — \`${process.env.SHORT_SHA || ''}\``,
    '| Stage | Result |',
    '|---|---|',
    ...stages.map(([job, label]) => `| ${label} | ${icon(result(job))} ${result(job)} |`),
    '',
    process.env.STG_URL ? `Staging: ${process.env.STG_URL}` : 'Staging: not configured',
    '',
    process.env.PROD_URL ? `Production: ${process.env.PROD_URL}` : 'Production: not configured',
    ''
].join('\n');

console.log(md);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
