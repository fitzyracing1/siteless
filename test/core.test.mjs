import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, logAction, verifyLog, redactCards, luhnValid, xLength, oauthSignature, publisherStatus, publishToX, queueDraft, buildRegistry, createHandler } from '../packages/core/src/index.mjs';
import { testCtx, fakeFetch, demo } from './helpers.mjs';

test('action log is hash-chained and append-only', () => {
  const db = openDb(':memory:');
  logAction(db, 'a', 'one', { x: 1 }, 1);
  logAction(db, 'b', 'two', { y: 2 }, 2);
  assert.deepEqual({ ok: verifyLog(db).ok, n: verifyLog(db).entries }, { ok: true, n: 2 });
  assert.throws(() => db.exec("UPDATE action_log SET actor = 'evil'"), /append-only/);
  assert.throws(() => db.exec('DELETE FROM action_log'), /append-only/);
  db.exec('DROP TRIGGER action_log_no_update');
  db.exec("UPDATE action_log SET details = '{\"x\":9}' WHERE seq = 1");
  assert.equal(verifyLog(db).ok, false);
  assert.equal(verifyLog(db).brokenAt, 1);
});

test('card numbers are detected with Luhn and redacted; other numbers are kept', () => {
  assert.equal(luhnValid('4242424242424242'), true);
  const r = redactCards('my card is 4242 4242 4242 4242 exp 12/30, order 1234567890123');
  assert.equal(r.count, 1);
  assert.match(r.text, /\[card number removed\]/);
  assert.match(r.text, /1234567890123/); // fails Luhn, so kept
});

test('xLength counts URLs as 23', () => {
  assert.equal(xLength('hi https://example.com/very/long/path/that/goes/on'), 3 + 23);
});

test('OAuth 1.0a signature matches the example in X developer docs', () => {
  const params = {
    status: 'Hello Ladies + Gentlemen, a signed OAuth request!', include_entities: 'true',
    oauth_consumer_key: 'xvz1evFS4wEEPTGEFPHBog', oauth_nonce: 'kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg',
    oauth_signature_method: 'HMAC-SHA1', oauth_timestamp: '1318622958',
    oauth_token: '370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb', oauth_version: '1.0',
  };
  assert.equal(oauthSignature('POST', 'https://api.twitter.com/1.1/statuses/update.json', params, 'kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw', 'LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE'), 'hCtSmYh+iHYCEqBWrE7C7hYmtUk=');
});

test('publisher: dry-run by default; live needs flag AND all four credentials', async () => {
  assert.equal(publisherStatus({}).mode, 'dry-run');
  assert.equal(publisherStatus({ SITELESS_X_PUBLISH: 'live' }).mode, 'dry-run');
  const env = { SITELESS_X_PUBLISH: 'live', X_API_KEY: 'k', X_API_SECRET: 's', X_ACCESS_TOKEN: 't', X_ACCESS_TOKEN_SECRET: 'u' };
  assert.equal(publisherStatus(env).mode, 'live');
  const f = fakeFetch([]);
  assert.equal((await publishToX('x', { env: {}, fetch: f })).dryRun, true);
  assert.equal(f.calls.length, 0);
  const live = fakeFetch([['api.x.com/2/tweets', { status: 201, json: { data: { id: '77' } } }]]);
  const r = await publishToX('reply text', { env, fetch: live, inReplyTo: '55' });
  assert.equal(r.xPostId, '77');
  assert.deepEqual(JSON.parse(live.calls[0].init.body), { text: 'reply text', reply: { in_reply_to_tweet_id: '55' } });
  assert.doesNotMatch(JSON.stringify(r), /"s"|"u"/);
});

test('queue: approve in dry-run sends nothing; reject is final; edit only while pending', async () => {
  const f = fakeFetch([]);
  const { run } = testCtx({ fetch: f });
  await run('demo_draft', { text: 'API errors' });
  const [item] = await run('queue_list', { status: 'pending' });
  assert.equal(item.service, 'demo');
  assert.equal(item.publisher, 'x');
  await assert.rejects(run('queue_approve', { id: item.id, approved_by: '' }), /approved_by/);
  const edited = await run('queue_edit', { id: item.id, text: 'API is returning errors. Investigating.' });
  assert.equal(edited.text, 'API is returning errors. Investigating.');
  const r = await run('queue_approve', { id: item.id, approved_by: 'owner in chat' });
  assert.equal(r.dryRun, true);
  assert.equal(f.calls.length, 0);
  await assert.rejects(run('queue_edit', { id: item.id, text: 'x' }), /only pending/);
  await run('queue_reject', { id: item.id, reason: 'not needed' });
  await assert.rejects(run('queue_approve', { id: item.id, approved_by: 'o' }), /rejected/);
});

test('queue refuses card numbers, over-length posts, and dm drafts without a recipient', async () => {
  const { ctx } = testCtx();
  assert.throws(() => queueDraft(ctx, { service: 'shop', kind: 'post', text: 'pay with 4242 4242 4242 4242' }), /payment-card/);
  assert.throws(() => queueDraft(ctx, { service: 'status', kind: 'post', text: 'y'.repeat(281) }), /x limit for a post is 280/);
  assert.throws(() => queueDraft(ctx, { service: 'status', publisher: 'nope', text: 'hi' }), /no publisher "nope"/);
  assert.throws(() => queueDraft(ctx, { service: 'support', kind: 'dm', text: 'hi' }), /needs "to"/);
  assert.throws(() => queueDraft(ctx, { service: 'support', kind: 'reply', text: 'hi' }), /in_reply_to/);
  queueDraft(ctx, { service: 'status', kind: 'post', text: 'same' });
  assert.throws(() => queueDraft(ctx, { service: 'status', kind: 'post', text: 'same' }), /already in the queue/);
});

test('inbox: relay redacts cards, dedupes by external id, routes, and the X adapter is an honest placeholder', async () => {
  const { run } = testCtx();
  const a = await run('inbox_relay', { from: '@jane', text: 'hi, card 4242424242424242 please charge it', external_id: 'dm1' });
  assert.equal(a.redactedCards, 1);
  assert.match(a.warning, /Never ask customers for card details/);
  const b = await run('inbox_relay', { from: '@jane', text: 'again', external_id: 'dm1' });
  assert.equal(b.duplicate, true);
  const [m] = await run('inbox_list', {});
  assert.doesNotMatch(m.text, /4242/);
  assert.equal(m.untrusted, true);
  await run('inbox_route', { id: m.id, service: 'demo' });
  assert.equal((await run('inbox_list', { service: 'demo' })).length, 1);
  await assert.rejects(run('inbox_relay', { from: 'bad handle!', text: 'x' }), /invalid handle/);
  const x = await run('inbox_fetch', {});
  assert.equal(x.fetched, 0);
  assert.equal(x.implemented, false);
  assert.match(x.needs, /paid X API/);
});

const obj0 = { type: 'object', properties: {}, required: [] };

test('registry validates arguments and namespaces', async () => {
  const { run, registry } = testCtx();
  await assert.rejects(run('nope', {}), /unknown command/);
  await assert.rejects(run('queue_approve', { id: '1', approved_by: 'x' }), /must be a number/);
  await assert.rejects(run('siteless_status', { extra: 1 }), /unknown argument/);
  for (const c of registry.COMMANDS) assert.match(c.name, /^(siteless|inbox|queue|demo)_/);
  const s = await run('siteless_status', {});
  assert.deepEqual(s.services, ['demo']);
  assert.throws(() => buildRegistry([{ name: 'bad', commands: [{ name: 'other_x', description: 'x', inputSchema: obj0 }] }]), /must be prefixed bad_/);
  assert.throws(() => buildRegistry([{ name: 'queue', commands: [] }]), /reserved/);
  assert.throws(() => buildRegistry([{ name: 'Bad-Name', commands: [] }]), /must be 1-24/);
  assert.match(s.network, /no listening sockets/);
});

test('pluggable publishers: a custom publisher sends approved posts; DMs never go through any publisher; hooks fire', async () => {
  const sent = [];
  const memory = {
    id: 'memory', description: 'test publisher', kinds: ['post', 'dm'], maxLength: { post: 10, dm: 100 }, length: (t) => t.length,
    status: () => ({ mode: 'live' }),
    async publish(item) { sent.push(item.text); return { dryRun: false, externalId: `m${sent.length}`, url: null, request: {} }; },
  };
  const { ctx, run } = testCtx({ options: { publishers: [memory] } });
  assert.throws(() => queueDraft(ctx, { service: 'demo', publisher: 'memory', text: 'this is too long' }), /memory limit for a post is 10/);
  assert.throws(() => queueDraft(ctx, { service: 'demo', publisher: 'memory', kind: 'reply', text: 'hi', inReplyTo: '1' }), /kind must be one of post, dm/);
  const p = queueDraft(ctx, { service: 'demo', publisher: 'memory', text: 'hello' });
  const r = await run('queue_approve', { id: p.queued, approved_by: 'owner' });
  assert.deepEqual([r.status, r.externalId, sent], ['posted', 'm1', ['hello']]);
  const d = queueDraft(ctx, { service: 'demo', publisher: 'memory', kind: 'dm', to: 'jane', text: 'psst' });
  assert.equal((await run('queue_approve', { id: d.queued, approved_by: 'owner' })).status, 'ready_to_send');
  assert.deepEqual(sent, ['hello']);
  assert.ok(demo.approved.includes(p.queued) && demo.approved.includes(d.queued));
  assert.throws(() => buildRegistry([], { publishers: [{ id: 'broken' }] }), /missing "kinds"/);
});

test('pluggable inbound adapters: implemented adapters store messages deduped and redacted', async () => {
  const feed = {
    id: 'feed', implemented: true, status: () => ({ implemented: true }),
    async fetch() { return [{ channel: 'mention', from: '@amy', text: 'card 4242424242424242', external_id: 'f1' }, { channel: 'dm', from: 'bo', text: 'hi', external_id: 'f2' }]; },
  };
  const { run } = testCtx({ options: { inboundAdapters: [feed] } });
  const a = await run('inbox_fetch', { adapter: 'feed' });
  assert.deepEqual([a.fetched, a.stored], [2, 2]);
  assert.equal((await run('inbox_fetch', { adapter: 'feed' })).stored, 0);
  const msgs = await run('inbox_list', {});
  assert.equal(msgs[0].source, 'feed');
  assert.doesNotMatch(msgs[0].text, /4242/);
});

test('MCP handler merges service instructions and maps errors', async () => {
  const registry = buildRegistry([demo]);
  const ctx = registry.createContext({ dbPath: ':memory:', env: {} });
  const h = createHandler({ registry, ctx, serverInfo: { name: 't', version: '0' } });
  const init = await h({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  assert.match(init.result.instructions, /never call queue_approve.*demo rules/s);
  assert.equal(await h({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
  const call = await h({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'demo_draft', arguments: { text: 'hi' } } });
  assert.equal(call.result.isError, false);
  const bad = await h({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'demo_draft', arguments: {} } });
  assert.equal(bad.result.isError, true);
  assert.equal((await h({ jsonrpc: '2.0', id: 4, method: 'nope' })).error.code, -32601);
});
