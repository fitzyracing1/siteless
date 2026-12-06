# @fitzyracing/siteless-core

The shared core every siteless service is built on. Published as
`@fitzyracing/siteless-core` on npm. Zero runtime dependencies; Node.js
built-ins only (Node 22.13 or newer).

```bash
npm install @fitzyracing/siteless-core@0.1.0
```

```js
import { buildRegistry, serve, queueDraft } from '@fitzyracing/siteless-core';
```


| File | What it is |
| --- | --- |
| `db.mjs` | SQLite (`node:sqlite`) storage, settings, and the hash-chained, trigger-protected append-only action log |
| `registry.mjs` | `buildRegistry(services, { publishers, inboundAdapters })`: one tool list from core + services; enforces `<service>_` prefixes; validates arguments against each tool's JSON schema |
| `mcp.mjs` | stdio JSON-RPC 2.0 MCP server (`initialize`, `tools/list`, `tools/call`, `ping`). Never listens on a port |
| `cli.mjs` | CLI parsing and help, mirroring the tools |
| `queue.mjs` | The outbox (approval queue): `post`, `reply`, `dm` drafts; approve / reject / edit / mark sent |
| `publishers.mjs` | Pluggable publisher interface + the X publisher (dry-run unless `SITELESS_X_PUBLISH=live` and 4 `X_*` env vars) |
| `x-publisher.mjs` | Low-level X client (OAuth 1.0a HMAC-SHA1), reused from universal-social |
| `inbox.mjs` | Inbound: owner relay (always works) + the inbound adapter interface (X adapter is a placeholder: paid API) |
| `text.mjs` | X length, Luhn card detection/redaction, handle validation |
| `core-commands.mjs` | Core tools every service gets: `siteless_status`, `siteless_audit_log`, `inbox_*`, `queue_*` |

## A service

```js
export default {
  name: 'notes',                       // tool prefix: notes_*
  schema: 'CREATE TABLE IF NOT EXISTS notes_items (...)',
  instructions: 'optional extra rules for the MCP host',
  commands: [{ name: 'notes_add', description, inputSchema, run(ctx, args) { ... } }],
  onQueueApproved(ctx, item) {},       // optional: called when one of its drafts leaves the outbox
  publishers: [],                      // optional: extra publishers (same interface as xPublisher)
  inboundAdapters: [],                 // optional: extra inbound adapters
  setup({ dataDir, env, log }) {},     // optional: one-time setup step run by `npm run setup`
};
```
