# discover-ai

## Vision

Give developers and agent hosts a way to discover the model IDs that supported agent tools and a configured OpenAI-compatible gateway advertise. Return one inventory format that callers can use for a model picker, a report, or a selector such as `agent-models`.

## Problem

Agent tools list models in different formats. Some expose a CLI catalog. Others require the active session. A gateway can advertise a deployment ID that differs from the upstream model ID. Callers need to know where each ID came from and which ID the route accepts.

## Principles

- Keep the exact launch ID in `id`. Include the upstream ID in `model` when the catalog supplies it or the caller provides an exact alias. The caller's alias takes precedence.
- Record catalog entries as `listed`. Give a session-only route the `session` catalog type so the caller knows to read the host's model picker.
- Read one catalog when the caller selects a route. Use the executable on `PATH`, the supplied client, or the configured gateway API root for that route.
- List the supported routes on the machine with zero catalog requests and zero child processes.
- Report a failed catalog read as an error. Reserve an empty candidate list for a successful empty catalog or a session-only route.
- Work must serve an established responsibility and respect explicit exclusions. Do only what the current task requests. Resolve a new responsibility or a conflict with the user before proceeding.

## Scope

### In scope

- Discover advertised model IDs from a selected agent tool or gateway catalog. Return each candidate with its route and exact launch ID.
- Identify catalog sources on `PATH` or in gateway configuration so callers can select one.
- Provide a JavaScript API and a JSON CLI. Return data that applications can consume directly.

### Out of scope

The host supplies session-only options and account access evidence. The integrating application filters candidates, chooses when to run a model, and sends requests with the launch ID. `agent-models` owns model ID parsing, prices, cost estimates and selection from supplied data. Applications can use either package on its own.

## Success criteria

- An agent tool's catalog gives the caller its advertised model IDs. An ID with settings retains the complete ID and has access `listed`.
- A gateway deployment called `review-prod` retains that ID when an alias supplies its upstream model. A selector can compare the upstream model, and the application can send `review-prod` to the gateway.
- With a supported executable and a configured gateway, the route list identifies both catalog sources without starting the executable or making a request.
- The caller can distinguish a session-only route, a catalog with zero models, and a failed catalog read.
- The same catalog works as a JSON file for a CLI caller and as an object for a JavaScript caller.
