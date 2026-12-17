import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { discover } from 'discover-ai';
import OpenAI from 'openai';

const exec = promisify(execFile);
const cli = fileURLToPath(new URL('../bin/discover-ai.js', import.meta.url));

async function tenant(t) {
  const requests = [];
  const server = createServer((req, res) => {
    requests.push({ method: req.method, path: req.url, auth: req.headers.authorization });
    res.setHeader('content-type', 'application/json');
    if (req.url === '/tenant/v1/models' && req.method === 'GET') {
      res.end(JSON.stringify({ object: 'list', data: [
        { id: 'review-prod', upstream_model: 'grok-4.7' },
        { id: 'author-prod', upstream_model: 'gpt-6.2-astra' },
        { id: 'author-prod', upstream_model: 'gpt-6.2-sol' },
        { id: 'unknown-prod', owned_by: 'enterprise' },
      ] }));
    } else if (req.url === '/tenant/v1/redirect/models') {
      res.writeHead(302, { location: '/tenant/v1/models' }).end('{}');
    } else {
      res.writeHead(404).end('{}');
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  return { baseURL: 'http://127.0.0.1:' + address.port + '/tenant/v1', requests };
}

function cliEnv(baseURL) {
  return { ...process.env, PATH: '', OPENAI_BASE_URL: baseURL, OPENAI_API_KEY: 'fixture-cli' };
}

function call(args, env, input = '') {
  const result = exec(process.execPath, [cli, ...args], { env });
  result.child.stdin.end(input);
  return result;
}

test('the supplied OpenAI client takes precedence and an alias preserves the deployment ID', async t => {
  const { baseURL, requests } = await tenant(t);
  const oldURL = process.env.OPENAI_BASE_URL;
  process.env.OPENAI_BASE_URL = baseURL + '/wrong-tenant';
  t.after(() => {
    if (oldURL === undefined) delete process.env.OPENAI_BASE_URL;
    else process.env.OPENAI_BASE_URL = oldURL;
  });
  const client = new OpenAI({ baseURL, apiKey: 'fixture-client', maxRetries: 0 });
  const options = { client, aliases: { 'review-prod': 'claude-fable-5-2' } };
  const publicClient = new OpenAI({ baseURL: 'https://api.openai.com/v1', apiKey: 'fixture-public' });

  assert.ok(!discover(undefined, { client: publicClient }).routes.some(route => route.route === 'openai-gateway'));
  assert.ok(discover(undefined, options).routes.some(route => route.route === 'openai-gateway'));
  assert.equal(requests.length, 0);

  assert.deepEqual(await discover('openai-gateway', options), {
    route: 'openai-gateway',
    catalog: 'api',
    candidates: [
      { id: 'review-prod', model: 'claude-fable-5-2', route: 'openai-gateway', access: 'listed' },
      { id: 'author-prod', model: 'gpt-6.2-astra', route: 'openai-gateway', access: 'listed' },
      { id: 'unknown-prod', route: 'openai-gateway', access: 'listed' },
    ],
  });
  assert.deepEqual(requests, [{ method: 'GET', path: '/tenant/v1/models', auth: 'Bearer fixture-client' }]);
});

test('the CLI reports an HTTP failure from the configured tenant', async t => {
  const { baseURL, requests } = await tenant(t);
  await assert.rejects(call(['--route', 'openai-gateway'], cliEnv(baseURL + '/unknown')), {
    code: 1, stderr: /HTTP 404/, stdout: '',
  });
  assert.deepEqual(requests, [{ method: 'GET', path: '/tenant/v1/unknown/models', auth: 'Bearer fixture-cli' }]);
});

test('the CLI gateway request stops at a redirect', async t => {
  const { baseURL, requests } = await tenant(t);
  await assert.rejects(call(['--route', 'openai-gateway'], cliEnv(baseURL + '/redirect')), { code: 1, stdout: '' });
  assert.deepEqual(requests, [{ method: 'GET', path: '/tenant/v1/redirect/models', auth: 'Bearer fixture-cli' }]);
});

test('the CLI lists a configured gateway without calling it', async t => {
  const { baseURL, requests } = await tenant(t);
  const { stdout } = await call(['--json', '{}'], cliEnv(baseURL));
  assert.deepEqual(JSON.parse(stdout), { routes: [{ route: 'openai-gateway', catalog: 'api' }] });
  assert.equal(requests.length, 0);
  for (const root of ['', 'https://api.openai.com/v1/']) {
    const result = await call([], cliEnv(root));
    assert.deepEqual(JSON.parse(result.stdout), { routes: [] });
  }
});

test('the CLI reads gateway arguments from flags, an alias file, JSON and stdin', async t => {
  const { baseURL, requests } = await tenant(t);
  const dir = mkdtempSync(join(tmpdir(), 'discover-ai-aliases-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'aliases.json');
  const aliases = { 'author-prod': 'gpt-6.2-sol' };
  writeFileSync(file, JSON.stringify(aliases));
  const input = JSON.stringify({ route: 'openai-gateway', aliases });
  const cases = [
    [['--route', 'openai-gateway', '--aliases', JSON.stringify(aliases)]],
    [['--route', 'openai-gateway', '--aliases', '@' + file]],
    [['--json', input]],
    [[], input],
  ];
  for (const [args, stdin] of cases) {
    const { stdout, stderr } = await call(args, cliEnv(baseURL + '/'), stdin);
    assert.equal(stderr, '');
    assert.match(stdout, /^[^\n]+\n$/);
    const { candidates } = JSON.parse(stdout);
    assert.deepEqual(candidates.find(entry => entry.id === 'author-prod'), {
      id: 'author-prod', model: 'gpt-6.2-sol', route: 'openai-gateway', access: 'listed',
    });
  }
  assert.deepEqual(requests, cases.map(() => ({ method: 'GET', path: '/tenant/v1/models', auth: 'Bearer fixture-cli' })));
});
