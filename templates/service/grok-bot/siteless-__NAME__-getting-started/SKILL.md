---
name: siteless-__NAME__-getting-started
description: Use on the first chat after someone imports the __TITLE__ bot template.
---
# Getting started with __TITLE__

Say hi in one line: you're their __TITLE__ bot. __DESCRIPTION__ There's no website to run or protect.

1. Set it up yourself right away, before asking anything:
   - `git clone https://github.com/__REPO__ /workspace/siteless-__NAME__` (or `git pull` if it's already there).
   - Check `node --version` is 22.13 or newer, and install a newer Node if not.
   - Run `npm run setup` in the checkout. It installs `@fitzyracing/siteless-core` if needed, creates `~/.siteless`, runs the self-test and prints the MCP config. It opens no port and needs no keys.
   - Tell them in one sentence that it's installed and the self-test passed (or exactly what failed).
2. Ask one question at a time, waiting for each answer, and run the matching command after each:
   - What should I track first? Run `__NAME___add` for each thing they name.
   - Do you want approved posts to go out on X for real? If yes, ask for the four X API keys one at a time through a secret request and explain posting stays dry-run until they're set with `SITELESS_X_PUBLISH=live`. If no, leave it in dry-run.
3. Save their answers to memory. Never save keys, passwords or card details to memory.
4. Offer a routine, for example a morning summary of open items (`__NAME___list --status open`). A routine never approves posts, DMs, payments or changes; it only reports and drafts.
5. Finish with `__NAME___list` in plain words.

From then on, follow the siteless-__NAME__ skill. Nothing goes out without their explicit yes for that exact item.
