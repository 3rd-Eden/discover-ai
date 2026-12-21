# discover-ai

![Discovery lifts a satellite with its orange launch tag still attached.](docs/discovery.png)

Build a model picker without writing a parser for each agent CLI. `discover-ai` reads one catalog at a time and gives you the same JSON format for agent tools and OpenAI-compatible gateways. Each model comes with its route and the exact ID to send back.

Say *discover-ai* out loud. Hear *Discovery*? That's the Space Shuttle I named it after.

A catalog tells you what the tool lists. Your application still needs to check account access and choose a model. For Claude, Gemini and Copilot, get the IDs from the host's model picker.

## Install

Use Node.js 22.12 or later. Run this in your application directory.

```sh
npm install discover-ai
```

## Quick start

First, find the routes on your machine.

```sh
npx discover-ai
```

The scan checks executables on `PATH` and your gateway settings. It starts no agent tools and makes no catalog requests. With only Grok Build on `PATH` and no gateway, you get this list.

```json
{"routes":[{"route":"grok-build","command":"grok","catalog":"cli"}]}
```

Choose a route from your list. For Grok Build, this runs `grok models`.

```sh
npx discover-ai --route grok-build
```

![The CLI finds Grok Build, then reads its sample catalog and returns grok-4.7 with listed access.](docs/flight.gif)

If Grok Build advertises only `grok-4.7`, you get this result. The examples below add line breaks for readability.

```json
{
  "route": "grok-build",
  "catalog": "cli",
  "candidates": [
    {
      "id": "grok-4.7",
      "route": "grok-build",
      "access": "listed"
    }
  ]
}
```

Keep `route` and `id` together. If the ID includes settings, keep those too. Treat `listed` as a catalog entry. Check access before launch.

To pass the result to another tool, save it after a successful read.

```sh
npx discover-ai --route grok-build > catalog.json
```

Check the exit status before you use the file. For example, the separate [agent-models](https://github.com/3rd-Eden/agent-models) package accepts it in `agent-models reviewer` with `--inventory @catalog.json`.

## Read a gateway catalog

Suppose your gateway calls a deployment `discovery`. You know it runs `grok-4.7`. Which name goes in the request?

![Send the deployment ID discovery to the gateway. Use the upstream model grok-4.7 for comparison.](docs/payload.png)

**Send `discovery`.** An alias adds the upstream name in `model` and leaves the launch ID in `id`. You can compare models across routes without losing the name your gateway expects.

Set `OPENAI_BASE_URL` to your gateway's API root, including the tenant path and API version. The CLI sends a GET request to `models` under that root. If you set `OPENAI_API_KEY`, it sends the key to that gateway as a bearer token. Check the destination first. An empty URL or the standard OpenAI API origin leaves the gateway out of the scan.

```sh
npx discover-ai --route openai-gateway \
  --aliases '{"discovery":"grok-4.7"}'
```

If the gateway lists only `discovery`, the result is below.

```json
{
  "route": "openai-gateway",
  "catalog": "api",
  "candidates": [
    {
      "id": "discovery",
      "route": "openai-gateway",
      "access": "listed",
      "model": "grok-4.7"
    }
  ]
}
```

An exact alias takes precedence over the gateway's `upstream_model`. Omit the alias to use the gateway's value. If neither source supplies a name, the candidate has no `model` field. You can also put the mapping in a JSON file and use `--aliases @aliases.json`.

## Choose a catalog source

| Catalog | Routes | Where to get model IDs |
| --- | --- | --- |
| `cli` | `codex`, `cursor`, `grok-build`, `opencode` | Read the tool's catalog with `--route`. |
| `session` | `claude`, `gemini`, `copilot` | Open the host's model picker. |
| `api` | `openai-gateway` | Read the gateway's models with `--route`. |

On Windows, the scan checks native `.exe` and `.com` files. Use the host session for tools that only have script shims.

### What if the list is empty?

![A session needs the host picker. An empty CLI or API catalog has no candidates. A failed read sends an error to stderr.](docs/signals.png)

If `routes` is empty, check `PATH` and `OPENAI_BASE_URL`. If `candidates` is empty, check `catalog` before you show a blank picker.

- A `session` route always returns an empty array. Ask the host for the options.
- A successful `cli` or `api` read can return zero candidates. CLI discovery skips duplicate IDs and the placeholders `auto` and `default`.
- If a read fails, the CLI exits with a nonzero status and writes the error to stderr. Discard the output.

## JSON input and output

The CLI writes one JSON value and a newline on success. Use `--json` instead of individual flags, or pipe the same object to stdin with no flags. Use `schema` to inspect the fields.

```sh
npx discover-ai --json '{"route":"grok-build"}'
printf '%s\n' '{"route":"grok-build"}' | npx discover-ai
npx discover-ai schema
```

## JavaScript API

With Grok Build on `PATH`, save this as `catalog.mjs` and run `node catalog.mjs`. You get the same catalog as in the quick start.

```js
import { discover } from 'discover-ai';

console.log(JSON.stringify(discover('grok-build'), null, 2));
```

Call `discover()` to list routes. Route scans and CLI reads are synchronous. If a CLI read fails, `discover` throws.

For a gateway, use the same environment settings as above and await the catalog. A failed gateway read rejects the promise.

```js
import { discover } from 'discover-ai';

const catalog = await discover('openai-gateway', {
  aliases: { discovery: 'grok-4.7' },
});
console.log(JSON.stringify(catalog, null, 2));
```

If you already have an OpenAI-compatible client, pass it as `options.client` in `discover(route, options)`. Its `baseURL` takes precedence over `OPENAI_BASE_URL`. Discovery calls `client.models.list()` with the client's authentication and reads the returned page's `data` array.

## Help and license

[Report an issue](https://github.com/3rd-Eden/discover-ai/issues) or see the [contribution guide](CONTRIBUTING.md) and [project vision](VISION.md). The [MIT license](LICENSE) applies.

🧶 Built with [Visionairy](https://github.com/3rd-Eden/visionairy)
