import { buildRegistry, queueDraft, str, obj } from '../packages/core/src/index.mjs';

export const T0 = Date.parse('2026-12-06T10:00:00Z');

/** A tiny service used to exercise the core. */
export const demo = {
  name: 'demo',
  instructions: 'demo rules',
  commands: [
    { name: 'demo_draft', description: 'Queue a demo post for approval.', inputSchema: obj({ text: str('text') }, ['text']), run: (ctx, a) => queueDraft(ctx, { service: 'demo', text: a.text }, 'owner') },
  ],
  approved: [],
  onQueueApproved(ctx, item) { demo.approved.push(item.id); },
};

export function testCtx({ env = {}, fetch, services = [demo], options, start = T0 } = {}) {
  const registry = buildRegistry(services, options);
  let t = start;
  const ctx = registry.createContext({ dbPath: ':memory:', env, fetch: fetch || (async () => { throw new Error('network disabled in tests'); }), now: () => (t += 1000) });
  const run = (name, args) => registry.runCommand(ctx, name, args);
  return { ctx, run, registry };
}

export function fakeFetch(routes) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    for (const [match, resp] of routes) if (String(url).includes(match)) return { ok: resp.status < 400, status: resp.status, json: async () => resp.json ?? {}, text: async () => resp.text ?? '' };
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
  };
  fn.calls = calls;
  return fn;
}
