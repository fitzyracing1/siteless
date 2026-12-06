#!/usr/bin/env node
// Scaffold a new standalone siteless service repo from templates/service/.
//
//   npm run new -- <name> [--out DIR] [--title "Title"] [--description "..."]
//                         [--author "Name"] [--repo owner/repo] [--year 2026]
//
// The result has its own package.json, tests, CI, and Grok Bot skills +
// template.json. It depends on @fitzyracing/siteless-core (pinned). This
// command does not touch the network: it symlinks the local packages/core
// into the new repo so tests and README generation work immediately. Run
// `npm install` in the service (or `npm run setup`) to fetch the published
// package and write package-lock.json before you publish the service.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync, statSync, symlinkSync, rmSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync, execFileSync } from 'node:child_process';

const KIT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE = join(KIT, 'templates', 'service');
const CORE_PKG = join(KIT, 'packages', 'core');
const RESERVED = new Set(['siteless', 'inbox', 'queue', 'core', 'test']);

function gitUser() {
  try { return execFileSync('git', ['config', 'user.name'], { encoding: 'utf8' }).trim(); } catch { return ''; }
}

export function parseNewArgs(argv) {
  const o = { name: argv[0] };
  for (let i = 1; i < argv.length; i++) {
    const k = argv[i];
    if (!k.startsWith('--')) throw new Error(`unexpected argument "${k}"`);
    o[k.slice(2)] = argv[++i];
  }
  return o;
}

/** Point <serviceDir>/node_modules/@fitzyracing/siteless-core at this kit's packages/core. */
export function linkLocalCore(serviceDir) {
  const destDir = join(serviceDir, 'node_modules', '@fitzyracing');
  mkdirSync(destDir, { recursive: true });
  const dest = join(destDir, 'siteless-core');
  rmSync(dest, { recursive: true, force: true });
  symlinkSync(CORE_PKG, dest);
  return dest;
}

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

export async function scaffold(opts) {
  const name = String(opts.name || '');
  if (!/^[a-z][a-z0-9]{0,23}$/.test(name)) throw new Error('usage: npm run new -- <name>  (name: 1-24 of a-z, 0-9, starting with a letter; it becomes the tool prefix, e.g. "notes" -> notes_add)');
  if (RESERVED.has(name)) throw new Error(`"${name}" is reserved`);
  const out = resolve(opts.out || join(process.cwd(), `siteless-${name}`));
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} exists and is not empty; refusing to overwrite`);
  const title = opts.title || `Siteless ${name[0].toUpperCase()}${name.slice(1)}`;
  const description = (opts.description || `A siteless ${name} service controlled through Grok Bot.`).replace(/"/g, "'");
  const author = opts.author || gitUser() || 'The authors';
  const repo = opts.repo || `your-github-user/siteless-${name}`;
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) throw new Error('--repo must look like owner/repo');
  const year = String(opts.year || new Date().getFullYear());
  const tokens = { __NAME__: name, __TITLE__: title, __DESCRIPTION__: description, __AUTHOR__: author, __REPO__: repo, __YEAR__: year };
  const sub = (s) => s.replace(/__(NAME|TITLE|DESCRIPTION|AUTHOR|REPO|YEAR)__/g, (m) => tokens[m]);

  const written = [];
  for (const src of walk(TEMPLATE)) {
    let rel = sub(relative(TEMPLATE, src));
    if (rel.endsWith('.tmpl')) rel = rel.slice(0, -5);
    if (rel === 'gitignore') rel = '.gitignore';
    const dst = join(out, rel);
    mkdirSync(dirname(dst), { recursive: true });
    writeFileSync(dst, sub(readFileSync(src, 'utf8')), { mode: statSync(src).mode });
    written.push(rel);
  }
  linkLocalCore(out);

  // README tool table from the generated service itself.
  const { createApp } = await import(pathToFileURL(join(out, 'src', 'app.mjs')).href + `?t=${Date.now()}`);
  const { registry } = createApp();
  const rows = registry.COMMANDS.map((c) => `| \`${c.name}\` | ${c.description.split(/\.\s(?=[A-Z])/)[0].replace(/\|/g, '/')} |`);
  const readme = join(out, 'README.md');
  writeFileSync(readme, readFileSync(readme, 'utf8').replace('__TOOLS__', ['| Tool | What it does |', '| --- | --- |', ...rows].join('\n')));

  const r = spawnSync(process.execPath, ['scripts/build-templates.mjs'], { cwd: out, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`building template.json failed: ${r.stderr}`);
  return { out, name, title, repo, files: written.length + 2 };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  scaffold(parseNewArgs(process.argv.slice(2))).then((r) => {
    console.log(`✔ created ${r.title} in ${r.out} (${r.files} files)\n\nNext:\n  cd ${r.out}\n  npm install          # fetches @fitzyracing/siteless-core and writes package-lock.json\n  npm test\n  npm run setup\n\nThen edit src/service.mjs (your tools), grok-bot/*/SKILL.md (how your bot runs it), and run npm run templates.`);
  }).catch((e) => { console.error(`new failed: ${e.message}`); process.exit(1); });
}
