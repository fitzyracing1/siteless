import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { scaffold, coreFingerprint } from '../scripts/new.mjs';

const cleanEnv = () => { const e = { ...process.env }; delete e.NODE_TEST_CONTEXT; return e; };
const node = (args, cwd) => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', ...args], { cwd, encoding: 'utf8', env: cleanEnv() });

test('npm run new generates a standalone service whose own tests, template check and setup pass', async () => {
  const root = mkdtempSync(join(tmpdir(), 'siteless-new-'));
  const out = join(root, 'siteless-bookings');
  const r = await scaffold({ name: 'bookings', out, title: 'Siteless Bookings', description: 'Takes bookings by DM.', author: 'Test Author', repo: 'someone/siteless-bookings', year: '2026' });
  assert.equal(r.out, out);
  for (const f of ['package.json', 'README.md', 'LICENSE', 'NOTICE', 'SECURITY.md', '.gitignore', '.github/workflows/ci.yml', 'src/service.mjs', 'bin/mcp.mjs', 'bin/cli.mjs',
    'grok-bot/bot.json', 'grok-bot/template.json', 'grok-bot/siteless-bookings/SKILL.md', 'grok-bot/siteless-bookings-getting-started/SKILL.md', 'vendor/siteless-core/index.mjs', 'vendor/siteless-core/CORE_VERSION.json']) {
    assert.ok(existsSync(join(out, f)), f);
  }
  const all = readdirSync(out, { recursive: true }).join('\n');
  assert.doesNotMatch(all, /__NAME__|\.tmpl/);
  for (const f of ['README.md', 'src/service.mjs', 'grok-bot/template.json', 'LICENSE', 'package.json']) assert.doesNotMatch(readFileSync(join(out, f), 'utf8'), /__[A-Z]+__/, f);
  assert.match(readFileSync(join(out, 'LICENSE'), 'utf8'), /Copyright \(c\) 2026 Test Author/);
  assert.match(readFileSync(join(out, 'README.md'), 'utf8'), /`bookings_add`/);
  const tpl = JSON.parse(readFileSync(join(out, 'grok-bot/template.json'), 'utf8'));
  assert.equal(tpl.profile.name, 'Siteless Bookings');
  assert.equal(tpl.gettingStarted.skill, 'siteless-bookings-getting-started');
  assert.match(tpl.skills[1].content, /git clone https:\/\/github\.com\/someone\/siteless-bookings/);
  assert.equal(JSON.parse(readFileSync(join(out, 'vendor/siteless-core/CORE_VERSION.json'), 'utf8')).sha256, coreFingerprint());
  assert.equal(coreFingerprint(join(out, 'vendor/siteless-core')), coreFingerprint());

  const t = node(['--test', 'test/*.test.mjs'], out);
  assert.equal(t.status, 0, t.stdout.slice(-2000));
  assert.match(t.stdout, /^[ℹ#] fail 0$/m); // spec reporter on Node 24, TAP on Node 22
  assert.equal(node(['scripts/build-templates.mjs', '--check'], out).status, 0);
  const s = node(['scripts/setup.mjs', '--data-dir', join(root, 'data'), '--skip-tests'], out);
  assert.equal(s.status, 0, s.stderr);
  assert.match(s.stdout, /"siteless-bookings"/);
});

test('scaffolder refuses bad names, reserved names and non-empty folders', async () => {
  const root = mkdtempSync(join(tmpdir(), 'siteless-new-'));
  await assert.rejects(scaffold({ name: 'Bad-Name', out: join(root, 'a') }), /usage/);
  await assert.rejects(scaffold({ name: 'queue', out: join(root, 'b') }), /reserved/);
  mkdirSync(join(root, 'c'));
  writeFileSync(join(root, 'c', 'keep.txt'), 'mine');
  await assert.rejects(scaffold({ name: 'notes', out: join(root, 'c') }), /not empty/);
  assert.equal(readFileSync(join(root, 'c', 'keep.txt'), 'utf8'), 'mine');
  await assert.rejects(scaffold({ name: 'notes', out: join(root, 'd'), repo: 'not a repo' }), /owner\/repo/);
});

test('sync-core refreshes a stale vendored core and nothing else', async () => {
  const root = mkdtempSync(join(tmpdir(), 'siteless-sync-'));
  const out = join(root, 'svc');
  await scaffold({ name: 'notes', out, author: 'T', repo: 'a/b' });
  const f = join(out, 'vendor/siteless-core/text.mjs');
  writeFileSync(f, readFileSync(f, 'utf8') + '\n// stale\n');
  const svc = readFileSync(join(out, 'src/service.mjs'), 'utf8');
  const r = node(['scripts/sync-core.mjs', out], process.cwd());
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /vendored core updated/);
  assert.equal(coreFingerprint(join(out, 'vendor/siteless-core')), coreFingerprint());
  assert.equal(readFileSync(join(out, 'src/service.mjs'), 'utf8'), svc);
  assert.match(node(['scripts/sync-core.mjs', out], process.cwd()).stdout, /already up to date/);
});
