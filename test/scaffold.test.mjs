import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync, lstatSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { scaffold } from '../scripts/new.mjs';

const cleanEnv = () => { const e = { ...process.env }; delete e.NODE_TEST_CONTEXT; return e; };
const node = (args, cwd) => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', ...args], { cwd, encoding: 'utf8', env: cleanEnv() });

test('npm run new generates a standalone service whose own tests, template check and setup pass', async () => {
  const root = mkdtempSync(join(tmpdir(), 'siteless-new-'));
  const out = join(root, 'siteless-bookings');
  const r = await scaffold({ name: 'bookings', out, title: 'Siteless Bookings', description: 'Takes bookings by DM.', author: 'Test Author', repo: 'someone/siteless-bookings', year: '2026' });
  assert.equal(r.out, out);
  for (const f of ['package.json', 'README.md', 'LICENSE', 'NOTICE', 'SECURITY.md', '.gitignore', '.github/workflows/ci.yml', 'src/service.mjs', 'bin/mcp.mjs', 'bin/cli.mjs',
    'grok-bot/bot.json', 'grok-bot/template.json', 'grok-bot/siteless-bookings/SKILL.md', 'grok-bot/siteless-bookings-getting-started/SKILL.md']) {
    assert.ok(existsSync(join(out, f)), f);
  }
  assert.equal(existsSync(join(out, 'vendor')), false);
  const all = readdirSync(out, { recursive: true }).join('\n');
  assert.doesNotMatch(all, /__NAME__|\.tmpl/);
  for (const f of ['README.md', 'src/service.mjs', 'grok-bot/template.json', 'LICENSE', 'package.json']) assert.doesNotMatch(readFileSync(join(out, f), 'utf8'), /__[A-Z]+__/, f);
  assert.match(readFileSync(join(out, 'LICENSE'), 'utf8'), /Copyright \(c\) 2026 Test Author/);
  assert.match(readFileSync(join(out, 'README.md'), 'utf8'), /`bookings_add`/);
  const pkg = JSON.parse(readFileSync(join(out, 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies['@fitzyracing/siteless-core'], '0.1.0');
  const linked = join(out, 'node_modules/@fitzyracing/siteless-core');
  assert.ok(lstatSync(linked).isSymbolicLink());
  assert.equal(realpathSync(linked), realpathSync('packages/core'));
  const tpl = JSON.parse(readFileSync(join(out, 'grok-bot/template.json'), 'utf8'));
  assert.equal(tpl.profile.name, 'Siteless Bookings');
  assert.equal(tpl.gettingStarted.skill, 'siteless-bookings-getting-started');
  assert.match(tpl.skills[1].content, /git clone https:\/\/github\.com\/someone\/siteless-bookings/);

  const t = node(['--test', 'test/*.test.mjs'], out);
  assert.equal(t.status, 0, t.stdout.slice(-2000));
  assert.match(t.stdout, /^[ℹ#] fail 0$/m); // spec reporter on Node 24, TAP on Node 22
  assert.equal(node(['scripts/build-templates.mjs', '--check'], out).status, 0);
  const s = node(['scripts/setup.mjs', '--data-dir', join(root, 'data'), '--skip-tests'], out);
  assert.equal(s.status, 0, s.stderr + s.stdout.slice(-500));
  assert.match(s.stdout, /"siteless-bookings"/);
  assert.match(s.stdout, /siteless-core already available/);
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
