import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const bron = (await readFile(new URL('../public/js/speler.js', import.meta.url), 'utf8')).replaceAll('\r\n', '\n');

// speler.js laadt paden die alleen de browser kent; daarom de twee stukken los uitvoeren.
const stuk = (begin, eind) => {
  const van = bron.indexOf(begin);
  const tot = bron.indexOf(eind, van);
  assert.ok(van >= 0 && tot > van, `niet gevonden: ${begin}`);
  return bron.slice(van, tot + eind.length);
};

test('Volgende maat schuift na pauze bij elke klik een maat door, ook de voortgangsbalk', () => {
  const maak = new Function(`
    let speelMaat = 3, doelMaat = null, lopendeMaat = 3, klik;
    const volgorde = [0, 1, 2, 3, 4, 5, 6, 7];
    const tijden = volgorde.map((maat) => maat * 2);
    const geladen = true;
    const geluid = { seq: { paused: true, currentTime: 6 } };
    const balk = { style: { width: '50%' } };
    const voortgangVulling = Object.assign(balk, { parentElement: { setAttribute() {} } });
    const maten = () => volgorde.map((maat) => ({ nummer: String(maat + 1) }));
    const eersteKeer = (maat) => volgorde.indexOf(maat);
    const voorintellerSeconden = () => 0;
    const werkTempoTekstBij = () => {};
    const volgende = { addEventListener: (soort, functie) => { klik = functie; } };
    const app = {
      stand: { partituur: { partijen: [{ maten: maten() }] } },
      meld: (naam, gegevens) => { if (naam === 'naar-maat') zetSpeelpositie(gegevens.maat); },
    };
    ${stuk('  function zetSpeelpositie(maat, vanaf = 0) {', '\n  }\n')}
    ${stuk("  volgende.addEventListener('click'", '\n  });\n')}
    return { klik: () => klik(), stand: () => ({ tijd: geluid.seq.currentTime, breedte: balk.style.width }) };
  `)();

  maak.klik();
  assert.deepEqual(maak.stand(), { tijd: 8, breedte: '62.5%' });
  maak.klik();
  assert.deepEqual(maak.stand(), { tijd: 10, breedte: '75%' });
});
