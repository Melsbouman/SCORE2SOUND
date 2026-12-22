// Duizenden willekeurige bewerkingen met een vast zaad: elke maat blijft precies vol en schrijfbaar.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  kopieerMaat, kopieerMaten, leegMaten, maakNoot, maakRust, nootBijLetter, splitsNoot, splitsRust,
  verplaatsNoot, verschuif, verschuifHalvetoon, vulMaatAan, zetAlter, zetDuur, zetToonhoogte,
} from '../src/model/corrigeren.mjs';
import { schrijfNoot, schrijfNootMetOverbinding, voegAkkoordNootToe } from '../src/model/invoeren.mjs';
import { BASISDUREN, isSchrijfbaar, neemtTijd, tijdlijn, tupletGroepen } from '../src/model/ritme.mjs';

const toon = (stap, octaaf = 4) => ({ stap, alter: 0, octaaf });
const noot = (start, duur, extra = {}) => ({
  soort: 'noot', start, duur, stem: 1, notenbalk: 1, toonhoogte: toon('C'), akkoord: false,
  overbinding: { begin: false, eind: false }, articulaties: [],
  legato: { begin: false, eind: false }, versiering: null, zekerheid: 1, ...extra,
});
const rust = (start, duur, extra = {}) => ({
  soort: 'rust', start, duur, stem: 1, notenbalk: 1, heleMaat: false, zekerheid: 1, ...extra,
});
const tri = (begin, eind) => ({ tuplet: { aantal: 3, normaal: 2, begin, eind } });

function maat(index, elementen, extra = {}) {
  return { index, nummer: index + 1, maatsoort: { teller: 4, noemer: 4 }, elementen, ...extra };
}

function stuk() {
  const inhoud = [
    [noot(0, 480, { overbinding: { begin: false, eind: false } }), noot(0, 480, { akkoord: true, toonhoogte: toon('E') }),
      noot(480, 160, tri(true, false)), noot(640, 160, tri(false, false)), rust(800, 160, tri(false, true)),
      noot(960, 960, { overbinding: { begin: true, eind: false } })],
    [noot(0, 480, { overbinding: { begin: false, eind: true } }),
      noot(480, 0, { voorslag: { schuin: true }, toonhoogte: toon('D') }), noot(480, 480), rust(960, 960)],
    // Twee stemmen op een balk.
    [noot(0, 960), noot(0, 480, { stem: 2, toonhoogte: toon('A', 3) }), rust(480, 1440, { stem: 2 }),
      noot(960, 320, tri(true, false)), noot(1280, 320, tri(false, false)), noot(1600, 320, tri(false, true))],
    [rust(0, 1920, { heleMaat: true })],
    [noot(0, 720), noot(720, 240), noot(960, 120), noot(1080, 120), noot(1200, 720)],
    [rust(0, 1920, { heleMaat: true })],
  ];
  return { partijen: [{ id: 'P1', maten: inhoud.map((elementen, index) => maat(index, elementen)) }] };
}

// Vast zaad: elke keer dezelfde reeks.
function toeval(zaad) {
  let staat = zaad;
  return (aantal) => {
    staat = (staat * 1103515245 + 12345) % 2147483648;
    return Math.floor(staat / 65536) % aantal;
  };
}

function controleer(partituur, melding) {
  const { maten } = partituur.partijen[0];
  maten.forEach((huidig, index) => {
    const waar = `${melding}, maat ${index}: ${JSON.stringify(huidig.elementen)}`;
    const stemmen = new Set(huidig.elementen.filter(neemtTijd).map((element) => element.stem));
    assert.ok(stemmen.has(1), `geen eerste stem (${waar})`);
    for (const stem of stemmen) {
      let positie = 0;
      for (const plek of tijdlijn(huidig, stem)) {
        assert.equal(plek.start, positie, `gat of overlap (${waar})`);
        assert.ok(plek.elementen.every((element) => element.start + element.duur === plek.einde), `scheef akkoord (${waar})`);
        for (const element of plek.elementen) {
          assert.ok(element.tuplet ? BASISDUREN.includes(element.duur * 3 / 2) : isSchrijfbaar(element.duur),
            `onschrijfbare duur ${element.duur} (${waar})`);
        }
        assert.ok(plek.elementen.length === 1 || plek.elementen.every((element) => element.soort === 'noot'), `rust in akkoord (${waar})`);
        positie = plek.einde;
      }
      assert.equal(positie, 1920, `maat niet vol (${waar})`);
      for (const groep of tupletGroepen(huidig, stem)) {
        assert.ok(isSchrijfbaar(groep.einde - groep.start), `halve triool (${waar})`);
        assert.ok(groep.plekken[0].elementen[0].tuplet.begin, `triool zonder begin (${waar})`);
        assert.ok(groep.plekken.at(-1).elementen[0].tuplet.eind, `triool zonder eind (${waar})`);
      }
    }
    for (const element of huidig.elementen) {
      if (!element.overbinding?.begin) continue;
      const einde = element.start + element.duur;
      const [doelMaat, doelStart] = einde === 1920 ? [maten[index + 1], 0] : [huidig, einde];
      assert.ok(doelMaat?.elementen.some((ander) => ander.soort === 'noot' && ander.overbinding.eind
        && ander.start === doelStart && ander.stem === element.stem
        && ander.toonhoogte.stap === element.toonhoogte.stap), `losse overbinding (${waar})`);
    }
  });
}

const DUREN = [30, 60, 90, 120, 160, 180, 240, 360, 480, 720, 960, 1440, 1680, 1920, 2400, 2880, 500];

function bewerk(partituur, kies) {
  const { maten } = partituur.partijen[0];
  const m = kies(maten.length);
  const elementen = maten[m].elementen;
  const e = kies(elementen.length);
  const id = `n-P1-${m}-${e}`;
  const duur = DUREN[kies(DUREN.length)];
  // Invoeren biedt alleen schrijfbare duren aan; zetDuur moet ook tegen andere kunnen.
  const invoerDuur = isSchrijfbaar(duur) ? duur : 480;
  const starts = [...new Set(elementen.filter((element) => element.stem === 1).map((element) => element.start))];
  const start = kies(3) === 0 ? kies(16) * 120 : starts[kies(starts.length)];
  const toonhoogte = toon('CDEFGAB'[kies(7)]);
  const m2 = kies(maten.length);
  const doel = `n-P1-${m2}-${kies(maten[m2].elementen.length)}`;
  const keuzes = [
    ['zetDuur', () => zetDuur(partituur, id, duur)],
    ['zetDuur', () => zetDuur(partituur, id, duur)],
    ['zetDuur', () => zetDuur(partituur, id, duur)],
    ['maakRust', () => maakRust(partituur, id)],
    ['maakNoot', () => maakNoot(partituur, id, toonhoogte)],
    ['nootBijLetter', () => nootBijLetter(partituur, id, toonhoogte.stap)],
    ['verschuif', () => verschuif(partituur, id, kies(2) ? 1 : -1)],
    ['verschuifHalvetoon', () => verschuifHalvetoon(partituur, id, kies(2) ? 1 : -1)],
    ['zetAlter', () => zetAlter(partituur, id, kies(3) - 1)],
    ['zetToonhoogte', () => zetToonhoogte(partituur, id, toonhoogte)],
    ['splitsNoot', () => splitsNoot(partituur, id)],
    ['splitsRust', () => splitsRust(partituur, id)],
    ['verplaatsNoot', () => verplaatsNoot(partituur, id, doel)],
    ['schrijfNoot', () => schrijfNoot(partituur, 'P1', m, start, invoerDuur, toonhoogte)],
    ['schrijfNootMetOverbinding', () => schrijfNootMetOverbinding(partituur, 'P1', m, start, invoerDuur, toonhoogte)],
    ['voegAkkoordNootToe', () => voegAkkoordNootToe(partituur, 'P1', m, start, toonhoogte)],
    ['kopieerMaat', () => kopieerMaat(partituur, 'P1', m, m2)],
    ['kopieerMaten', () => kopieerMaten(partituur, Math.min(m, m2), Math.max(m, m2), kies(maten.length))],
    ['leegMaten', () => (kies(10) === 0 ? leegMaten(partituur, m, m) : partituur)],
    ['vulMaatAan', () => vulMaatAan(partituur, 'P1', m)],
  ];
  const [naam, doe] = keuzes[kies(keuzes.length)];
  return { naam: `${naam}(${id}, start ${start}, duur ${duur}, doel ${doel})`, doe };
}

// De enige fouten die de invoer mag geven.
const INVOERFOUTEN = /past niet|Geen maat meer|geen noot|staat al/;

test('willekeurige bewerkingen houden elke maat vol, schrijfbaar en ongedaan te maken', () => {
  let gedaan = 0;
  for (let zaad = 1; zaad <= 40; zaad += 1) {
    const kies = toeval(zaad);
    let partituur = stuk();
    controleer(partituur, 'beginstuk');
    for (let stap = 0; stap < 150; stap += 1) {
      const voor = JSON.stringify(partituur);
      const { naam, doe } = bewerk(partituur, kies);
      const melding = `zaad ${zaad}, stap ${stap}, ${naam}`;
      let na = partituur;
      try {
        na = doe();
      } catch (fout) {
        assert.match(fout.message, INVOERFOUTEN, melding);
      }
      assert.equal(JSON.stringify(partituur), voor, `invoer veranderd (${melding})`);
      if (JSON.stringify(na) !== voor) gedaan += 1;
      controleer(na, melding);
      partituur = na;
    }
  }
  assert.ok(gedaan > 1500, `te weinig bewerkingen: ${gedaan}`);
});

test('duur wijzigen maakt een scheve maat nooit schever', () => {
  const afstand = (huidig) => Math.abs(huidig.elementen.filter(neemtTijd)
    .reduce((einde, element) => Math.max(einde, element.start + element.duur), 0) - 1920);
  for (let zaad = 1; zaad <= 300; zaad += 1) {
    const kies = toeval(zaad);
    const elementen = [];
    let positie = 0;
    const lengte = zaad % 2 ? 960 + kies(3) * 240 : 2160 + kies(4) * 240;
    while (positie < lengte) {
      const duur = Math.min([120, 240, 480, 960][kies(4)], lengte - positie);
      elementen.push(kies(3) ? noot(positie, duur) : rust(positie, duur));
      positie += duur;
    }
    let partituur = { partijen: [{ id: 'P1', maten: [maat(0, elementen)] }] };
    for (let stap = 0; stap < 8; stap += 1) {
      const huidig = partituur.partijen[0].maten[0];
      const e = kies(huidig.elementen.length);
      const duur = [120, 240, 480, 960, 1920][kies(5)];
      const na = zetDuur(partituur, `n-P1-0-${e}`, duur);
      assert.ok(afstand(na.partijen[0].maten[0]) <= afstand(huidig), `zaad ${zaad}, stap ${stap}: ${JSON.stringify(huidig.elementen)} -> ${e}=${duur}`);
      partituur = na;
    }
  }
});
