# Get started

## Run a ready-made service

Import its Grok Bot template (Siteless Status, Siteless Shop, Siteless
Support, Siteless Ops, or Universal Social), say hi, and the bot clones the
repo, runs `npm run setup`, and asks you one setup question at a time.

Or tell any Grok Bot:

> Clone <https://github.com/fitzyracing1/siteless-shop> to /workspace/siteless-shop,
> run `npm run setup`, then follow `grok-bot/siteless-shop-getting-started/SKILL.md` with me.

By hand: `git clone`, `npm run setup`, and add the printed MCP config to any
MCP host that supports local stdio servers.

## Build your own

1. Click **Use this template** on GitHub (or clone this repo).
2. `npm run new -- <name> --out ../siteless-<name> --title "..." --description "..." --repo you/siteless-<name>`
3. In the new folder, run `npm install` to fetch
   `@fitzyracing/siteless-core@0.1.0` and write `package-lock.json`. Commit the
   lockfile. Then edit `src/service.mjs` (your tools), `test/service.test.mjs`,
   and the two `grok-bot/*/SKILL.md` files. Run `npm run templates`, `npm test`,
   `npm run setup`.
4. Push it to its own repo. CI runs `npm ci`, the tests, the template check,
   setup twice and the secrets scan.
5. Stage a Grok Bot template from `grok-bot/template.json`: create a bot, add
   the two skills, set the getting-started skill. No memories, routines or
   plugins are included, so nothing personal ships.

Or import **Siteless Builder** and let it do steps 2 to 5 with you.

## Going live (only when you're ready)

- X posting: set `SITELESS_X_PUBLISH=live` and the four `X_*` keys in the
  environment of the MCP process (never in the repo, never in chat).
- Even live, every post, DM and change still waits for your yes on that exact item.
