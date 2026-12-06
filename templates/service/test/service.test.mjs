import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testCtx, fakeFetch } from './helpers.mjs';

test('__NAME__: add, list, set status', async () => {
  const { run } = testCtx();
  const a = await run('__NAME___add', { title: 'First', body: 'card 4242 4242 4242 4242 should vanish' });
  assert.doesNotMatch(a.body, /4242/);
  await run('__NAME___set_status', { id: a.id, status: 'done' });
  assert.equal((await run('__NAME___list', { status: 'done' })).length, 1);
  await assert.rejects(run('__NAME___set_status', { id: 99, status: 'done' }), /no item/);
});

test('__NAME__: drafts wait in the outbox; approve is dry-run and sends nothing', async () => {
  const f = fakeFetch([]);
  const { run } = testCtx({ fetch: f });
  const a = await run('__NAME___add', { title: 'Launch' });
  const d = await run('__NAME___draft_post', { id: a.id });
  assert.equal(d.status, 'pending');
  const r = await run('queue_approve', { id: d.queued, approved_by: 'owner in chat' });
  assert.equal(r.dryRun, true);
  assert.equal(f.calls.length, 0);
  assert.equal((await run('siteless_audit_log', {})).verify.ok, true);
});
