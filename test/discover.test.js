import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../bin/discover-ai.js', import.meta.url));

function run(args, env, input = '') {
  return spawnSync(process.execPath, [cli, ...args], { env, input, encoding: 'utf8' });
}

function catalog(args, env, input) {
  const result = run(args, env, input);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.match(result.stdout, /^[^\n]+\n$/);
  return JSON.parse(result.stdout);
}

function fixtures(t) {
  const dir = mkdtempSync(join(tmpdir(), 'discover-ai-path-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('list installed routes and session markers without starting a process', { skip: process.platform === 'win32' }, t => {
  const dir = fixtures(t);
  const marker = join(dir, 'catalog-calls');
  const record = 'printf "%s\\n" "$*" >> "$DISCOVER_FIXTURE_MARKER"\n';
  writeFileSync(join(dir, 'claude'), '#!/bin/sh\n' + record + 'exit 9\n', { mode: 0o755 });
  writeFileSync(join(dir, 'grok'), '#!/bin/sh\n' + record + '[ "$1" = models ] || exit 9\n'
    + 'printf "%s\\n" "Available models:" "  - default" "  - auto" "  - claude-fable-5-2" "  * grok-4.7 (default)" "  - grok-4.7"\n', { mode: 0o755 });
  const env = { ...process.env, PATH: dir, OPENAI_BASE_URL: '', DISCOVER_FIXTURE_MARKER: marker };

  assert.deepEqual(catalog([], env), { routes: [
    { route: 'claude', command: 'claude', catalog: 'session' },
    { route: 'grok-build', command: 'grok', catalog: 'cli' },
  ] });
  assert.deepEqual(catalog(['--route', 'claude'], env), { route: 'claude', catalog: 'session', candidates: [] });
  assert.equal(existsSync(marker), false);

  assert.deepEqual(catalog(['--route', 'grok-build'], env), { route: 'grok-build', catalog: 'cli', candidates: [
    { id: 'claude-fable-5-2', route: 'grok-build', access: 'listed' },
    { id: 'grok-4.7', route: 'grok-build', access: 'listed' },
  ] });
  assert.equal(readFileSync(marker, 'utf8'), 'models\n');
});

test('read Cursor, Codex and OpenCode catalogs with exact IDs', { skip: process.platform === 'win32' }, t => {
  const dir = fixtures(t);
  const env = { ...process.env, PATH: dir, OPENAI_BASE_URL: '' };
  const cases = [
    ['cursor', 'cursor-agent', '--list-models', 'Available models\nauto - Auto\ngrok-4.7[context=256k] - Grok', 'grok-4.7[context=256k]'],
    ['codex', 'codex', 'debug models', '{"models":[{"slug":"gpt-6.2-astra"}]}', 'gpt-6.2-astra'],
    ['opencode', 'opencode', 'models', 'my-gateway/grok-4.7', 'my-gateway/grok-4.7'],
  ];
  for (const [route, command, args, output, id] of cases) {
    writeFileSync(join(dir, command), '#!/bin/sh\n[ "$*" = "' + args + '" ] || exit 9\nprintf "%s\\n" \'' + output + '\'\n', { mode: 0o755 });
    assert.deepEqual(catalog(['--route', route], env), { route, catalog: 'cli', candidates: [{ id, route, access: 'listed' }] });
  }
});

test('errors identify the route or executable and leave stdout empty', { skip: process.platform === 'win32' }, t => {
  const dir = fixtures(t);
  writeFileSync(join(dir, 'grok'), '#!/bin/sh\nexit 9\n', { mode: 0o755 });
  const env = { ...process.env, PATH: dir, OPENAI_BASE_URL: '' };
  for (const [route, message] of [
    ['grok-build', /grok-build catalog failed: exit 9/],
    ['codex', /CLI executable missing: codex/],
    ['unknown', /Unknown discovery route: unknown/],
  ]) {
    const result = run(['--route', route], env);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, message);
  }
});

test('schema has a working example and CLI rejects invalid input', () => {
  const env = { ...process.env, PATH: '', OPENAI_BASE_URL: '' };
  const schema = catalog(['schema'], env);
  assert.deepEqual(Object.keys(schema.commands), ['discover']);
  const { fields, example } = schema.commands.discover;
  assert.deepEqual(Object.keys(fields), ['route', 'aliases']);
  assert.deepEqual(catalog(['--json', JSON.stringify(example)], env), { routes: [] });

  for (const [args, message] of [
    [['--route', 'codex', '--json', '{}'], /takes --json or flags/],
    [['--json', '{"rout":"codex"}'], /no field "rout"/],
    [['--json', '{"route":12}'], /field "route" must be a string/],
    [['--aliases', '[]'], /field "aliases" must be a JSON object/],
  ]) {
    const result = run(args, env);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, message);
  }
});
