#!/usr/bin/env node
/**
 * Render deploy helper (Node 20+, no dependencies).
 *
 *   deploy   --service <id> --commit <sha> [--label backend] [--timeout 1200]
 *            Records the currently live deploy, deploys exactly <sha>, waits
 *            until it is live (or fails), and writes outputs:
 *              <label>_previous_deploy_id, <label>_deploy_id, <label>_status
 *   rollback --service <id> --to <deployId> [--label backend]
 *            Rolls the service back to a previous deploy and waits for it.
 *
 * Env: RENDER_API_KEY (required), GITHUB_OUTPUT / GITHUB_STEP_SUMMARY (optional).
 * API reference: https://api-docs.render.com/reference
 */
import { appendFileSync } from 'node:fs';

const API = 'https://api.render.com/v1';
const TERMINAL_OK = new Set(['live']);
const TERMINAL_FAIL = new Set(['build_failed', 'update_failed', 'canceled', 'pre_deploy_failed', 'deactivated']);

const args = (() => {
    const [command, ...rest] = process.argv.slice(2);
    const opts = { command };
    for (let i = 0; i < rest.length; i += 2) opts[rest[i].replace(/^--/, '')] = rest[i + 1];
    return opts;
})();

const key = process.env.RENDER_API_KEY;
if (!key) fail('RENDER_API_KEY is not set');
if (!args.service) fail('--service is required');
const label = args.label || 'service';
const timeoutMs = (Number(args.timeout) || 1200) * 1000;

function fail(message) {
    console.error(`::error::${message}`);
    process.exit(1);
}

function output(name, value) {
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${label}_${name}=${value ?? ''}\n`);
}

function summary(line) {
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
}

async function render(method, path, body) {
    for (let attempt = 1; attempt <= 5; attempt++) {
        const res = await fetch(`${API}${path}`, {
            method,
            headers: {
                Authorization: `Bearer ${key}`,
                Accept: 'application/json',
                ...(body ? { 'Content-Type': 'application/json' } : {})
            },
            body: body ? JSON.stringify(body) : undefined
        });
        if (res.status === 429 || res.status >= 500) {
            await sleep(5000 * attempt);
            continue;
        }
        const text = await res.text();
        const data = text ? JSON.parse(text) : null;
        if (!res.ok) fail(`Render API ${method} ${path} → ${res.status}: ${data?.message || text}`);
        return { status: res.status, data };
    }
    fail(`Render API ${method} ${path} kept failing (rate limit / server error)`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function currentLiveDeployId() {
    const { data } = await render('GET', `/services/${args.service}/deploys?status=live&limit=1`);
    return data?.[0]?.deploy?.id || '';
}

/** Render may answer 202 (queued) without a body; find the deploy for this commit. */
async function findDeployForCommit(commit, notBefore) {
    for (let i = 0; i < 20; i++) {
        const { data } = await render('GET', `/services/${args.service}/deploys?limit=10`);
        const match = (data || []).map((d) => d.deploy)
            .find((d) => d.commit?.id === commit && new Date(d.createdAt).getTime() >= notBefore - 60000);
        if (match) return match;
        await sleep(5000);
    }
    fail(`Could not find the queued deploy for commit ${commit}`);
}

async function waitForDeploy(deployId) {
    const started = Date.now();
    let last = '';
    while (Date.now() - started < timeoutMs) {
        const { data } = await render('GET', `/services/${args.service}/deploys/${deployId}`);
        if (data.status !== last) {
            console.log(`[${label}] ${deployId}: ${data.status} (${Math.round((Date.now() - started) / 1000)}s)`);
            last = data.status;
        }
        if (TERMINAL_OK.has(data.status) || TERMINAL_FAIL.has(data.status)) {
            return { status: data.status, seconds: Math.round((Date.now() - started) / 1000) };
        }
        await sleep(15000);
    }
    return { status: 'timeout', seconds: Math.round(timeoutMs / 1000) };
}

async function deploy() {
    if (!args.commit) fail('--commit is required for deploy');
    const previous = await currentLiveDeployId();
    output('previous_deploy_id', previous);
    console.log(`[${label}] currently live: ${previous || '(none)'}; deploying ${args.commit}`);

    const requestedAt = Date.now();
    const { status, data } = await render('POST', `/services/${args.service}/deploys`, {
        commitId: args.commit,
        clearCache: 'do_not_clear'
    });
    const created = status === 201 && data?.id ? data : await findDeployForCommit(args.commit, requestedAt);
    output('deploy_id', created.id);

    const result = await waitForDeploy(created.id);
    output('status', result.status);
    summary(`| ${label} | \`${args.commit.slice(0, 7)}\` | ${created.id} | ${result.status === 'live' ? '✅' : '❌'} ${result.status} | ${result.seconds}s |`);
    if (result.status !== 'live') fail(`[${label}] deploy ${created.id} ended as ${result.status}`);
}

async function rollback() {
    if (!args.to) fail('--to <deployId> is required for rollback');
    console.log(`[${label}] rolling back to ${args.to}`);
    const { data } = await render('POST', `/services/${args.service}/rollback`, { deployId: args.to });
    const result = await waitForDeploy(data.id);
    output('rollback_status', result.status);
    summary(`| ${label} | rollback → ${args.to} | ${data.id} | ${result.status === 'live' ? '✅' : '❌'} ${result.status} | ${result.seconds}s |`);
    if (result.status !== 'live') fail(`[${label}] rollback ended as ${result.status}`);
}

if (args.command === 'deploy') await deploy();
else if (args.command === 'rollback') await rollback();
else fail('Usage: render-deploy.mjs deploy|rollback --service <id> ...');
