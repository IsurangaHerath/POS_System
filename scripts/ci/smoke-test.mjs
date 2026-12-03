#!/usr/bin/env node
/**
 * Post-deploy smoke test / uptime probe (Node 20+, no dependencies).
 *
 *   node smoke-test.mjs --name production --api https://x/api --web https://y
 *        [--expect-version <sha>] [--retries 6] [--soft]
 *
 * Checks: API health (200, db ok, optional version == sha), a public API route,
 * the frontend page, and — if SMOKE_USERNAME / SMOKE_PASSWORD are set — login,
 * /auth/me and a product listing. Writes a table to the GitHub run summary.
 * Exit 1 on failure unless --soft (used by the scheduled monitor: report only).
 */
import { appendFileSync } from 'node:fs';

const opts = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
    const key = argv[i].replace(/^--/, '');
    if (key === 'soft') opts.soft = true;
    else opts[key] = argv[++i];
}
const name = opts.name || 'environment';
const api = (opts.api || '').replace(/\/+$/, '');
const web = (opts.web || '').replace(/\/+$/, '');
const retries = Number(opts.retries ?? 6);
if (!api || !web) {
    console.error('Usage: smoke-test.mjs --name <env> --api <url> --web <url> [--expect-version sha] [--soft]');
    process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function timed(url, init = {}) {
    const t0 = Date.now();
    try {
        const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(60000), ...init });
        const text = await res.text();
        let json = null;
        try { json = JSON.parse(text); } catch { /* not JSON */ }
        return { status: res.status, ms: Date.now() - t0, text, json };
    } catch (error) {
        return { status: 0, ms: Date.now() - t0, text: '', json: null, error: error.message };
    }
}

/** Retries a check (Render free instances cold-start; new deploys need a moment). */
async function check(label, fn) {
    let last;
    for (let attempt = 0; attempt <= retries; attempt++) {
        last = await fn();
        if (last.ok) break;
        if (attempt < retries) await sleep(10000);
    }
    results.push({ label, ...last });
    return last;
}

const results = [];

await check('API health', async () => {
    const r = await timed(`${api}/health`);
    const v = r.json?.version;
    if (r.status !== 200) return { ok: false, ms: r.ms, detail: `HTTP ${r.status}${r.error ? ` ${r.error}` : ''} ${r.json?.status || ''}`.trim() };
    if (!r.json?.db?.ok) return { ok: false, ms: r.ms, detail: 'database not ok' };
    if (opts['expect-version'] && v !== opts['expect-version']) {
        return { ok: false, ms: r.ms, detail: `version ${String(v).slice(0, 7)} ≠ expected ${opts['expect-version'].slice(0, 7)}` };
    }
    return { ok: true, ms: r.ms, detail: `version ${String(v).slice(0, 7)} · db ${r.json.db.latency_ms}ms · migrations ${r.json.migrations}` };
});

await check('Public API route', async () => {
    const r = await timed(`${api}/settings/currency`);
    return { ok: r.status === 200, ms: r.ms, detail: `HTTP ${r.status}` };
});

await check('Frontend page', async () => {
    const r = await timed(`${web}/`);
    const looksBuilt = /<div id="root"/.test(r.text) && /\/assets\/[^"']+\.js/.test(r.text);
    return { ok: r.status === 200 && looksBuilt, ms: r.ms, detail: r.status === 200 && !looksBuilt ? 'HTML missing app bundle' : `HTTP ${r.status}` };
});

if (process.env.SMOKE_USERNAME && process.env.SMOKE_PASSWORD) {
    let token = '';
    await check('Login', async () => {
        const r = await timed(`${api}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: process.env.SMOKE_USERNAME, password: process.env.SMOKE_PASSWORD })
        });
        token = r.json?.data?.tokens?.accessToken || '';
        return { ok: r.status === 200 && !!token, ms: r.ms, detail: `HTTP ${r.status}` };
    });
    if (token) {
        const auth = { headers: { Authorization: `Bearer ${token}` } };
        await check('Authenticated /auth/me', async () => {
            const r = await timed(`${api}/auth/me`, auth);
            return { ok: r.status === 200, ms: r.ms, detail: `HTTP ${r.status}` };
        });
        await check('Product listing', async () => {
            const r = await timed(`${api}/products?limit=1`, auth);
            return { ok: r.status === 200, ms: r.ms, detail: `HTTP ${r.status}` };
        });
    }
}

const failed = results.filter((r) => !r.ok);
const md = [
    `### ${failed.length ? '🔴' : '🟢'} ${name} — ${failed.length ? `${failed.length} check(s) failing` : 'healthy'}`,
    `API \`${api}\` · Web \`${web}\``,
    '',
    '| Check | Result | Time | Detail |',
    '|---|---|---|---|',
    ...results.map((r) => `| ${r.label} | ${r.ok ? '✅' : '❌'} | ${r.ms} ms | ${r.detail || ''} |`),
    ''
].join('\n');

console.log(md);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`);
if (failed.length && !opts.soft) process.exit(1);
