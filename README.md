# discover-ai

**Find the models your agent tools and gateway advertise.** `discover-ai` reads catalogs from supported agent tools and a configured OpenAI-compatible gateway. Use the same JSON format for a model picker or agent workflow, with the exact ID and route for each model.

For Claude, Gemini, and Copilot model lists, use the host's model picker.

## Install

Use Node.js 22.12 or later. Install the package in your application directory.

```sh
npm install discover-ai
```

## Quick start

List the catalog sources first. The route scan checks local executables and gateway settings. It starts zero agent tools and sends zero catalog requests.

```sh
npx discover-ai
```

Choose a route from the list. For `grok-build`, `discover-ai` runs Grok Build's model list command. If the catalog advertises only `grok-4.7`, you get this result.

```sh
npx discover-ai --route grok-build
```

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

Use `id` as the launch ID and `route` to identify the tool that accepts it. The `listed` status means the catalog advertises the model. Confirm access in your account before you run it.

Save the catalog for the next step in an agent workflow.

```sh
npx discover-ai --route grok-build > catalog.json
```

After discovery succeeds, pass the saved file to your selector. For example, `agent-models reviewer` accepts it through the `--inventory @catalog.json` option.

## Read a gateway catalog

A gateway may call a model `review-prod`. Keep that ID for requests to the gateway and use an alias to tell your application which model is behind it.

Set `OPENAI_BASE_URL` to the gateway's API root, including the tenant path and API version. The command sends a `GET` request to the `models` collection at that root. If you set `OPENAI_API_KEY`, the request uses it as a bearer token. A blank URL or the standard OpenAI API root leaves the gateway route out of the list.

```sh
npx discover-ai --route openai-gateway \
  --aliases '{"review-prod":"grok-4.7"}'
```

If the gateway advertises only `review-prod`, the result keeps its original `id` and adds the upstream `model` from the alias.

```json
{
  "route": "openai-gateway",
  "catalog": "api",
  "candidates": [
    {
      "id": "review-prod",
      "route": "openai-gateway",
      "access": "listed",
      "model": "grok-4.7"
    }
  ]
}
```

An explicit alias takes precedence over the gateway's `upstream_model` field. If the gateway supplies the upstream model, you can omit the alias.

## Catalog sources

| Catalog | Routes | Result when you choose the route |
| --- | --- | --- |
| `cli` | `codex`, `cursor`, `grok-build`, `opencode` | The model IDs from the tool's catalog command. |
| `session` | `claude`, `gemini`, `copilot` | An empty `candidates` array. Read the models from the host's model picker. |
| `api` | `openai-gateway` | The deployment IDs from the gateway's `models` collection. |

On Windows, route discovery checks native `.exe` and `.com` files. Use the host session for tools exposed through script shims.

## JSON input and output

Use `--aliases @aliases.json` to read aliases from a file. You can also supply the same arguments with `--json` or pipe a JSON object to the CLI with no flags.

```sh
npx discover-ai --json '{"route":"grok-build"}'
printf '%s\n' '{"route":"grok-build"}' | npx discover-ai
npx discover-ai schema
```

A successful catalog read writes one JSON value followed by a newline. A failed read exits nonzero and writes an error to stderr.

## JavaScript API

Save this example as `catalog.mjs` and run `node catalog.mjs` with Grok Build on `PATH`. It returns the same catalog as the CLI example.

```js
import { discover } from 'discover-ai';

console.log(JSON.stringify(discover('grok-build'), null, 2));
```

Use `discover()` to list catalog sources. Route lists and CLI catalogs are synchronous. With the gateway environment set as above, await its catalog.

```js
import { discover } from 'discover-ai';

const catalog = await discover('openai-gateway', {
  aliases: { 'review-prod': 'grok-4.7' },
});
console.log(JSON.stringify(catalog, null, 2));
```

If your application already has an OpenAI-compatible client, pass it in the `client` option. Discovery reads `client.baseURL` in preference to the environment URL and calls `client.models.list()` with the client's authentication. CLI catalog failures throw. Gateway catalog failures reject the promise.

## Contributing and license

`discover-ai` uses the [MIT license](LICENSE). In the source checkout, see the [contribution guide](CONTRIBUTING.md) and [project vision](VISION.md).
