import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { klikMarge, raaktElement } from '../src/model/klik-doel.mjs';

const noot = { id: 'n-P1-0-0', kader: { left: 100, right: 110, top: 50, bottom: 80 } };

test('met de muis moet je de noot bijna raken, met de vinger niet', () => {
  assert.equal(raaktElement([noot], 120, 65, klikMarge('mouse')), null);
  assert.equal(raaktElement([noot], 120, 65, klikMarge('touch')), noot.id);
  assert.equal(raaktElement([noot], 113, 65, klikMarge('mouse')), noot.id);
  assert.equal(klikMarge('pen'), 14);
  assert.equal(klikMarge(undefined, true), 14);
  assert.equal(klikMarge(''), 4);
});

test('bij twee noten binnen de marge wint de dichtstbijzijnde', () => {
  const tweede = { id: 'n-P1-0-1', kader: { left: 116, right: 126, top: 50, bottom: 80 } };
  assert.equal(raaktElement([noot, tweede], 114, 65, 14), tweede.id);
});

test('het notenbeeld gebruikt de marge van de aanwijzer', () => {
  const bron = readFileSync(new URL('../public/js/weergave.js', import.meta.url), 'utf8');
  assert.match(bron, /klikMarge\(gebeurtenis\.pointerType/);
});
