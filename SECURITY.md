# Security model

A siteless service has **no website, no admin panel and no network
listener**. It is driven through an MCP host (Grok Bot) or the CLI on the
machine where it runs, and the only public output goes through an outbox
that the owner approves one item at a time. This page is honest about what
that removes and what it does not. Every generated service ships its own
copy.

## What the no-site design removes

| Removed | Why it is gone |
|---|---|
| Web attacks (XSS, CSRF, clickjacking, session theft, admin brute force) | No HTML is served and there are no logins. |
| Exposed ports, web-framework RCE, DDoS on the app | The MCP server talks only over stdin/stdout to the process that started it. The safety test fails the build if `node:http`, `node:https`, `node:net`, `node:tls`, `node:dgram`, `createServer` or `.listen(` appear in shipped code. |
| A hosted database to breach | One SQLite file per service in `~/.siteless` (folder mode 0700). Nothing is uploaded. |
| Card data exposure | Luhn-valid card numbers are removed from inbound text and refused in drafts. |
| Silent auto-posting | Only `queue_approve` on one item, with `approved_by` recorded, sends anything, and only through that item's publisher. Publishers default to dry-run. DM drafts are never sent by software. |
| Undetected history edits | Every action goes into an append-only, SHA-256 hash-chained log. SQLite triggers reject UPDATE and DELETE; `siteless_audit_log` re-verifies the chain. |

## What still matters (the remaining attack surface)

1. **The bot is the control panel.** Whoever can talk to the assistant can
   ask it to approve. The MCP instructions and Grok Bot skills tell it to
   require the owner's explicit OK for each item, and approvals record who
   approved, but the real control is the assistant's rules and the account
   it runs under.
2. **Prompt injection is the new XSS.** DMs, mentions, HTTP bodies and
   command output are attacker-controlled text. They are stored as data and
   marked untrusted, but a model can still be fooled. Approval steps exist so
   a fooled model can only draft, not act.
3. **The machine.** Anyone with your user account can read the database and
   environment and run the CLI. The hash chain makes edits detectable, not
   impossible: someone with write access could rebuild it. Patch the machine
   and back up `~/.siteless`.
4. **Publisher keys.** The X keys (`X_API_KEY`, `X_API_SECRET`,
   `X_ACCESS_TOKEN`, `X_ACCESS_TOKEN_SECRET`) let anyone post as you. Keep
   them in environment variables or a secret manager, never in a repo. CI
   fails on committed `.env` files and common token patterns.
5. **Inbound with no listener.** Without a port there are no webhooks, so
   anything that needs a callback (payments, chat events) is polled by an
   adapter or relayed by the owner. That is slower, and it is the price of
   having nothing to attack.
6. **X itself.** Posts are public and permanent once seen. X's rules and
   rate limits apply. Reading mentions and DMs needs a paid X API plan; the
   built-in X inbound adapter is a placeholder that says so.
7. **Dependencies.** None. Node.js built-ins only. Keep Node.js up to date.

## Reporting a problem

Open a private security advisory on the repository, or contact the owner
directly. Please do not open a public issue for an unfixed vulnerability.
