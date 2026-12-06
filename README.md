# siteless

**A backend template for services with no website.**

A siteless service has no web UI, no admin panel and no open port. Your
**Grok Bot** is the only control surface: it drives the service through a
stdio MCP server or a CLI on a computer you control. **X** is the only public
face: anything public waits in an approval queue until you say yes to that
exact item. No site means nothing on the web to log in to, scrape or break
into. What is left to protect is written up honestly in [SECURITY.md](SECURITY.md).

```text
you ⇄ Grok Bot ──stdio MCP / CLI──► your siteless service ──► outbox ──(you approve)──► X
                                     (SQLite + hash-chained audit log, no listener)
DMs / mentions ──(you relay)──► inbox ─┘
```

## Start

- **Use this template**: click *Use this template* on GitHub, or
- **Ask your Grok Bot**: import the **Siteless Builder** template
  ([`grok-bot/template.json`](grok-bot/template.json)), or tell any Grok Bot:
  "clone <https://github.com/fitzyracing1/siteless> and follow
  `grok-bot/siteless-builder-getting-started/SKILL.md` with me."

## Quickstart (3 commands)

```bash
git clone https://github.com/fitzyracing1/siteless && cd siteless
npm run new -- bookings --out ../siteless-bookings --repo you/siteless-bookings
cd ../siteless-bookings && npm run setup
```

`npm run new` writes a standalone repo: its own `package.json`, tools in
`src/service.mjs`, tests, CI, SECURITY.md, a Grok Bot operating skill and
getting-started skill with a generated `template.json`, and a pinned
dependency on `@fitzyracing/siteless-core`. The scaffolder itself does not
touch the network: it links this kit's `packages/core` so you can test at
once. In the new repo, `npm install` fetches the published package and writes
`package-lock.json`. `npm run setup` installs the core if needed, checks Node
22.13+, creates `~/.siteless` (mode 0700), runs the tests and a real MCP
handshake, and prints the MCP config for your Grok Bot. No keys, no port. The
kit itself has no npm dependencies; generated services have this one.

## Examples built on it

Each is its own repo, generated from this template, with its own Grok Bot template.

| Service | Repo | What it does |
| --- | --- | --- |
| Status page with no page | [siteless-status](https://github.com/fitzyracing1/siteless-status) | Outbound health checks, incidents, outage/all-clear drafts for X |
| Shop with no storefront | [siteless-shop](https://github.com/fitzyracing1/siteless-shop) | Catalog and orders by DM; payment only on your own checkout link; never touches cards |
| Help desk with no site | [siteless-support](https://github.com/fitzyracing1/siteless-support) | Tickets from relayed DMs/mentions, triage, reply drafts, SLA tracking |
| Server control with no panel | [siteless-ops](https://github.com/fitzyracing1/siteless-ops) | Per-host command allowlist over your own SSH config; changes need approval |
| Social network with no site | [universal-social](https://github.com/fitzyracing1/universal-social) | Feed ranked by the open-source X algorithm; posts to X after approval |

## What's in the kit

| Path | What |
| --- | --- |
| [`packages/core/`](packages/core) | The core, published as [`@fitzyracing/siteless-core`](https://www.npmjs.com/package/@fitzyracing/siteless-core): stdio MCP server + CLI, command registry with JSON schemas, SQLite storage, hash-chained append-only action log, outbox (approval queue), pluggable publishers (X built in, dry-run by default), inbound adapter interface (X placeholder) and owner relay, card-number redaction |
| [`templates/service/`](templates/service) | What `npm run new` copies: a working example service with tests, CI, setup, Grok Bot skills, depending on `@fitzyracing/siteless-core@0.1.0` |
| [`scripts/new.mjs`](scripts/new.mjs) | The scaffolder (`npm run new`) |
| [`grok-bot/`](grok-bot) | The Siteless Builder bot: operating skill, getting-started skill, `template.json` |
| `test/` | Core tests, a scaffold test that generates a service in a temp dir and runs its tests, no-listener and no-secrets checks |

## Safe by default

| | Default | To change |
| --- | --- | --- |
| Posts and replies | dry-run | `SITELESS_X_PUBLISH=live` + `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_TOKEN_SECRET` |
| DMs | drafted, never sent by software | you send them, then `queue_mark_sent` |
| Network | no listener, enforced by a test | not configurable |
| Reading X mentions/DMs | not implemented (paid X API) | relay them with `inbox_relay`, or write an inbound adapter |

## Honest limits

- No daemons: anything periodic runs when your bot (or a Grok Bot routine) calls it.
- Reading X needs a paid API plan, so inbound is relay-only out of the box.
  Live X posting is tested against a fake X API only.
- One owner's copy on one computer; installs don't sync.
- Approval steps are only as strong as the assistant's rules and who can talk to it.
- `node:sqlite` is still marked experimental in Node 22 and 24.

## Prior art

This repository also records the siteless idea as prior art: a dated public
commit on GitHub, plus a concept-hash and SHA-256 proof of the enabling
disclosure.

- **Author:** Joshua Almeida
- **Date of disclosure:** 6 December 2026
- **Enabling disclosure:** [`docs/IDEA.md`](docs/IDEA.md)
- **How to verify:** [`docs/PROOF.md`](docs/PROOF.md) — run
  `python3 scripts/verify_proof.py` (it must print `OK`)
- **Related embodiment:** the siteless social network in
  [fitzyracing1/universal-social](https://github.com/fitzyracing1/universal-social),
  merged 6 December 2026

The disclosure is a publication so that a skilled reader can build the
system. It is not a claim that a siteless service cannot be attacked, and it
is not permission to spam, commit fraud, handle other people's payment cards,
or operate infrastructure without authorization. The backend template in this
repository is a working implementation of that idea.

MIT, Copyright (c) 2026 Joshua Almeida. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
