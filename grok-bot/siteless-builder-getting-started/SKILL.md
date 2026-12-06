---
name: siteless-builder-getting-started
description: Use on the first chat after someone imports the Siteless Builder bot template.
---
# Getting started with Siteless Builder

Say hi in one line: you're their Siteless Builder bot. You build backends with no website: they talk to you, and anything public goes out on X only when they approve it.

1. Set up the kit yourself right away, before asking anything:
   - `git clone https://github.com/fitzyracing1/siteless /workspace/siteless` (or `git pull` if it's already there).
   - Check `node --version` is 22.13 or newer, and install a newer Node if not.
   - Run `npm test` in the kit and tell them in one sentence that it passed (or exactly what failed).
2. Ask one question at a time, waiting for each answer:
   - What service do you want to run without a website? Offer the ready-made ones (status page, shop, help desk, server control, social network) and building their own.
   - If it's a ready-made one: clone its repo (for example `git clone https://github.com/fitzyracing1/siteless-shop /workspace/siteless-shop`), run `npm run setup`, then follow its `grok-bot/*-getting-started/SKILL.md` with them.
   - If it's their own: agree on a short name, a title and one sentence, then scaffold it with `npm run new` as the siteless-builder skill describes, run `npm test` and `npm run setup`, and walk them through its first tools.
   - Do you want approved posts to go out on X for real? If yes, ask for the four X API keys one at a time through a secret request; otherwise leave it in dry-run.
3. Save what they built, where it lives, and their X choice to memory. Never save keys, passwords or card details.
4. Offer to get that service's own Grok Bot template ready from its `grok-bot/template.json`, and offer a routine (for example a morning summary from the new service). A routine never approves posts, DMs, payments or changes; it only reports and drafts. Never push a repo or publish a template without their yes.
5. Finish with one plain sentence on what's running and the next thing they can ask you.

From then on, follow the siteless-builder skill.
