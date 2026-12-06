// __TITLE__: your siteless service. Start here.
//
// Every tool is named __NAME___<verb>, has a JSON schema, and is exposed both
// as an MCP tool (bin/mcp.mjs) and a CLI command (bin/cli.mjs). Anything
// public goes through queueDraft() into the outbox and waits for the owner's
// queue_approve. Replace these example "items" with your own domain.
import { logAction, plain, plainAll, str, num, obj, enumOf, queueDraft, owner, clip, redactCards } from '../vendor/siteless-core/index.mjs';

const schema = `
CREATE TABLE IF NOT EXISTS __NAME___items (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
`;

function item(ctx, id) {
  const r = plain(ctx.db.prepare('SELECT * FROM __NAME___items WHERE id = ?').get(id));
  if (!r) throw new Error(`no item #${id}`);
  return r;
}

const commands = [
  {
    name: '__NAME___add',
    description: 'Add an item (example tool: replace with your own).',
    inputSchema: obj({ title: str('short title'), body: str('optional details') }, ['title']),
    run(ctx, a) {
      const now = ctx.now();
      const r = ctx.db.prepare('INSERT INTO __NAME___items (title, body, created_at, updated_at) VALUES (?, ?, ?, ?)').run(clip(a.title, 120), redactCards(a.body || '').text, now, now);
      const id = Number(r.lastInsertRowid);
      logAction(ctx.db, owner(ctx), '__NAME___add', { id }, ctx.now());
      return item(ctx, id);
    },
  },
  {
    name: '__NAME___list',
    description: 'List items, optionally by status.',
    inputSchema: obj({ status: enumOf(['open', 'done'], 'filter') }),
    run(ctx, a) {
      return plainAll(a.status ? ctx.db.prepare('SELECT * FROM __NAME___items WHERE status = ? ORDER BY id').all(a.status) : ctx.db.prepare('SELECT * FROM __NAME___items ORDER BY id').all());
    },
  },
  {
    name: '__NAME___set_status',
    description: 'Mark an item open or done.',
    inputSchema: obj({ id: num('item id'), status: enumOf(['open', 'done'], 'new status') }, ['id', 'status']),
    run(ctx, a) {
      item(ctx, a.id);
      ctx.db.prepare('UPDATE __NAME___items SET status = ?, updated_at = ? WHERE id = ?').run(a.status, ctx.now(), a.id);
      logAction(ctx.db, owner(ctx), '__NAME___set_status', { id: a.id, status: a.status }, ctx.now());
      return item(ctx, a.id);
    },
  },
  {
    name: '__NAME___draft_post',
    description: 'Draft a public post about an item into the outbox. Nothing is sent until queue_approve with the owner\'s explicit OK.',
    inputSchema: obj({ id: num('item id'), text: str('optional custom text') }, ['id']),
    run(ctx, a) {
      const it = item(ctx, a.id);
      return queueDraft(ctx, { service: '__NAME__', kind: 'post', text: a.text || `Update: ${it.title}`, ref: `item:${it.id}` }, owner(ctx));
    },
  },
];

export default { name: '__NAME__', schema, commands };
