#!/usr/bin/env node

import { readFileSync } from 'node:fs';

import { Command } from 'commander';

import { discover } from '../src/discover/index.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const description = 'Read advertised model IDs from an agent tool or a configured OpenAI-compatible gateway. Run without a route to list catalog sources.';
const fields = {
  route: { type: 'string', required: false, description: 'Route from the route list.' },
  aliases: { type: 'json', required: false, description: 'Map gateway deployment IDs to upstream model IDs.' },
};

const program = new Command()
  .name(pkg.name)
  .description(description)
  .version(pkg.version)
  .configureOutput({ writeOut: text => process.stderr.write(text) })
  .option('--route <route>', fields.route.description)
  .option('--aliases <object>', fields.aliases.description + ' Use inline JSON or @path.')
  .option('--json <object>', 'Pass arguments as a JSON object.')
  .action(async options => {
    const { route, aliases } = validate(await readInput(options));
    emit(await discover(route, { aliases }));
  });

program.command('schema')
  .description('Print the JSON fields and a working example.')
  .action(() => emit({
    call: `${pkg.name} --json <object>`,
    stdin: 'The same object, when you pass no flags.',
    flags: 'The same fields. Use inline JSON or @path for aliases.',
    stdout: 'One JSON value and a newline on success. A schema mismatch exits nonzero and names the field.',
    commands: { discover: { description, example: {}, fields } },
  }));

function emit(value) {
  process.stdout.write(JSON.stringify(value) + '\n');
}

function usage(message) {
  return new Error(`error: ${pkg.name} ${message}. Example: {}`);
}

function readJson(text, field) {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`error: ${field} is not JSON`);
  }
}

function readAliases(text) {
  if (!text.startsWith('@')) return readJson(text, '--aliases');
  const path = text.slice(1);
  let contents;
  try {
    contents = readFileSync(path, 'utf8');
  } catch {
    throw new Error(`error: could not read --aliases: ${path}`);
  }
  return readJson(contents, '--aliases');
}

async function readInput({ route, aliases, json }) {
  const hasFlags = route !== undefined || aliases !== undefined;
  if (json !== undefined) {
    if (hasFlags) throw usage('takes --json or flags, not both');
    return readJson(json, '--json');
  }
  if (hasFlags) {
    const input = {};
    if (route !== undefined) input.route = route;
    if (aliases !== undefined) input.aliases = readAliases(aliases);
    return input;
  }
  if (process.stdin.isTTY) return {};

  let text = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) text += chunk;
  return text.trim() ? readJson(text, 'stdin') : {};
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validate(input) {
  if (!isObject(input)) throw usage('expects a JSON object');
  const unknown = Object.keys(input).find(key => !Object.hasOwn(fields, key));
  if (unknown !== undefined) throw usage(`has no field "${unknown}". Fields: route, aliases`);
  if (input.route !== undefined && typeof input.route !== 'string') throw usage('field "route" must be a string');
  if (input.aliases !== undefined && !isObject(input.aliases)) throw usage('field "aliases" must be a JSON object');
  return input;
}

try {
  await program.parseAsync(process.argv);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : error}\n`);
  process.exitCode = 1;
}
