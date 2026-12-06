import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTemplate, parseSkill } from '../templates/service/scripts/build-templates.mjs';

test('Siteless Builder template.json is in sync and has the recipe shape', () => {
  const { path, body } = buildTemplate('grok-bot');
  assert.equal(readFileSync(path, 'utf8'), body, 'stale: run npm run templates');
  const r = JSON.parse(body);
  assert.deepEqual(Object.keys(r), ['profile', 'skills', 'gettingStarted', 'memory', 'routines', 'plugins']);
  assert.equal(r.profile.name, 'Siteless Builder');
  assert.equal(r.gettingStarted.skill, 'siteless-builder-getting-started');
  assert.deepEqual([r.memory, r.routines, r.plugins], [[], [], []]);
  for (const s of r.skills) {
    assert.equal(parseSkill(s.content).name, s.name);
    assert.doesNotMatch(s.content, /Joshua|Almeida|\/home\/box|\.secrets|@gmail\.com/);
  }
});

test('builder skills: clone the kit, scaffold with npm run new, strict rules', () => {
  const op = readFileSync('grok-bot/siteless-builder/SKILL.md', 'utf8');
  const gs = readFileSync('grok-bot/siteless-builder-getting-started/SKILL.md', 'utf8');
  assert.match(op, /npm run new -- <name>/);
  assert.match(op, /Never push code, create a repository, publish a template, or deploy without the owner's explicit yes/);
  assert.match(op, /explicit yes in chat for that exact text/);
  assert.match(gs, /git clone https:\/\/github\.com\/fitzyracing1\/siteless \/workspace\/siteless/);
  assert.match(gs, /one question at a time/i);
  assert.match(gs, /routine never approves/i);
});
