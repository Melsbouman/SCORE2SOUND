import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { zoekElement } from '../src/model/corrigeren.mjs';
import { verwijderElement, zetLegato } from '../src/model/noten-bewerken.mjs';
import { maakTriool } from '../src/model/triolen.mjs';

// Een nagemaakte pagina: genoeg om de editor te starten, toetsen te sturen en op knoppen te klikken.
function nepElement(tag) {
  const eigen = {
    tagName: tag, children: [], attributen: {}, luisteraars: {}, dataset: {}, style: {}, textContent: '',
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute(naam, waarde) { this.attributen[naam] = String(waarde); },
    getAttribute(naam) { return this.attributen[naam] ?? null; },
    removeAttribute(naam) { delete this.attributen[naam]; },
    append(...delen) { this.children.push(...delen.filter((deel) => typeof deel === 'object')); },
    appendChild(deel) { this.append(deel); return deel; },
    prepend(...delen) { this.children.unshift(...delen); },
    replaceChildren(...delen) { this.children = delen.filter(Boolean); },
    addEventListener(soort, luisteraar) { this.luisteraars[soort] = luisteraar; },
    removeEventListener() {},
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    contains: () => false,
    remove() {},
    focus() {},
  };
  return eigen;
}

function nepDocument() {
  const vlak = nepElement('div');
  const luisteraars = {};
  return {
    vlak,
    luisteraars,
    documentElement: nepElement('html'),
    body: nepElement('body'),
    createElement: nepElement,
    createElementNS: (ruimte, tag) => nepElement(tag),
    createDocumentFragment: () => nepElement('#fragment'),
    getElementById: (id) => (id === 'editor' ? vlak : null),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener(soort, luisteraar) { (luisteraars[soort] ??= []).push(luisteraar); },
    removeEventListener() {},
  };
}

let module;
async function laadEditor() {
  if (module) return module;
  const bron = await readFile(new URL('../public/js/views/editor.js', import.meta.url), 'utf8');
  const hier = new URL('../public/js/views/editor.js', import.meta.url);
  const herschreven = bron.replace(/from (['"])([^'"]+)\1/g, (alles, aanhaling, pad) => {
    const doel = pad.startsWith('/src/') ? new URL(`..${pad}`, import.meta.url) : new URL(pad, hier);
    return `from '${doel.href}'`;
  });
  module = await import(`data:text/javascript,${encodeURIComponent(herschreven)}`);
  return module;
}

const rust = (start, duur) => ({
  soort: 'rust', start, duur, stem: 1, notenbalk: 1, heleMaat: false, zekerheid: 1,
});
const noot = (start, stap, extra = {}) => ({
  soort: 'noot', start, duur: 480, stem: 1, notenbalk: 1, toonhoogte: { stap, alter: 0, octaaf: 5 },
  akkoord: false, overbinding: { begin: false, eind: false }, articulaties: [], zekerheid: 1, ...extra,
});

function maakPartituur(maten) {
  return {
    titel: 'Proef',
    partijen: [{
      id: 'p1',
      naam: 'Cornet',
      transpositie: { chromatisch: 0, diatonisch: 0 },
      maten: maten.map((elementen, index) => ({
        index,
        nummer: String(index + 1),
        maatsoort: { teller: 4, noemer: 4 },
        sleutel: { teken: 'G', regel: 2 },
        toonsoort: { kwinten: 0 },
        elementen,
      })),
    }],
  };
}

const heleRust = () => [{ ...rust(0, 1920), heleMaat: true }];

async function opstelling(maten = [heleRust(), heleRust()]) {
  const document = nepDocument();
  globalThis.document = document;
  globalThis.window = { confirm: () => true, prompt: () => null };
  globalThis.MutationObserver = class { observe() {} };
  const { start } = await laadEditor();
  const luisteraars = {};
  const app = {
    stand: { partituur: maakPartituur(maten), meldingen: [], project: null },
    op(naam, functie) { (luisteraars[naam] ??= []).push(functie); },
    meld(naam, gegevens) { for (const functie of luisteraars[naam] ?? []) functie(gegevens); },
    zet(wijziging) {
      Object.assign(this.stand, wijziging);
      for (const [sleutel, waarde] of Object.entries(wijziging)) this.meld(sleutel, waarde);
    },
  };
  start(app);
  app.meld('kies-maat', { maat: 0 });

  const toets = (key, extra = {}) => {
    const gebeurtenis = { key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, target: null, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {}, ...extra };
    for (const luisteraar of document.luisteraars.keydown) luisteraar(gebeurtenis);
  };
  const tik = (...toetsen) => toetsen.forEach((key) => toets(key));
  const ctrl = (key) => toets(key, { ctrlKey: true });
  const alles = (element) => [element, ...(element.children ?? []).flatMap(alles)];
  const knop = (naam) => alles(document.vlak).find((element) => element.attributen?.['aria-label'] === naam);
  const klik = (naam) => knop(naam).luisteraars.click({ preventDefault() {}, stopPropagation() {} });
  const maat = (index = 0) => app.stand.partituur.partijen[0].maten[index].elementen;
  const noten = (index = 0) => maat(index).filter((element) => element.soort === 'noot');
  const kies = (...elementen) => {
    const ids = elementen.map((element) => `n-p1-0-${element}`);
    app.meld('kies-noot', { id: ids[0], ids });
  };
  const tekst = () => alles(document.vlak).map((element) => element.textContent).join(' | ');
  return { app, toets, tik, ctrl, knop, klik, maat, noten, kies, tekst };
}

test('in de invoerstand voert b een B in en kiezen -, + en = het voorteken', async () => {
  const { tik, noten } = await opstelling();
  tik('n', 'b', '-', 'e', '+', 'f', '=', 'g');
  assert.deepEqual(noten().map((n) => [n.toonhoogte.stap, n.toonhoogte.alter]), [['B', 0], ['E', -1], ['F', 1], ['G', 0]]);
});

test('Ctrl+Z en Ctrl+Y gaan in de invoerstand over de hele geschiedenis', async () => {
  const { tik, ctrl, noten } = await opstelling();
  // Sluiten en opnieuw openen: dat zijn twee sessies.
  tik('n', 'c', 'd', 'n', 'n');
  ctrl('z');
  ctrl('z');
  assert.equal(noten().length, 0);
  ctrl('y');
  ctrl('y');
  assert.equal(noten().length, 2);
  // De cursor stond na de herstelde noten; de volgende komt erachter.
  tik('e');
  assert.deepEqual(noten().map((n) => n.start), [0, 480, 960]);
});

test('Backspace haalt de laatste noot weg en zet de cursor terug', async () => {
  const { tik, noten } = await opstelling();
  tik('n', 'c', 'd', 's', 'Backspace');
  assert.equal(noten().length, 1);
  tik('e');
  assert.deepEqual(noten().map((n) => n.start), [0, 480]);
});

test('duurcijfers betekenen op een gekozen noot hetzelfde als bij het invoeren', async () => {
  const invoer = await opstelling();
  invoer.tik('n', '4', 'c');
  assert.equal(invoer.noten()[0].duur, 960);
  const keuze = await opstelling([[noot(0, 'C'), rust(480, 1440)]]);
  keuze.kies(0);
  keuze.tik('4');
  assert.equal(keuze.noten()[0].duur, 960);
  assert.ok(keuze.knop('Halve noot (4)'));
});

test('s zet staccato, Shift+S splitst', async () => {
  const invoer = await opstelling();
  invoer.tik('n', 'c', 's');
  assert.deepEqual(invoer.noten()[0].articulaties, ['staccato']);
  const keuze = await opstelling([[noot(0, 'C'), rust(480, 1440)]]);
  keuze.kies(0);
  keuze.tik('s');
  assert.deepEqual(keuze.noten()[0].articulaties, ['staccato']);
  keuze.kies(0);
  keuze.toets('S', { shiftKey: true });
  assert.equal(keuze.noten().length, 2);
});

test('punt- en voortekenknoppen gelden in de invoerstand voor de volgende noot', async () => {
  const { tik, klik, noten } = await opstelling();
  tik('n');
  klik('Punt (.)');
  klik('Kruis (+)');
  tik('f');
  assert.deepEqual([noten()[0].duur, noten()[0].toonhoogte.alter], [720, 1]);
  klik('Halve noot (4)');
  tik('g');
  assert.equal(noten()[1].duur, 960);
});

test('rust met spatie in een triool laat geen noot staan en de cursor loopt door', async () => {
  const { tik, maat, noten } = await opstelling();
  tik('n', 'c', 't', ' ', 'e', 'f');
  assert.deepEqual(maat().slice(0, 4).map((e) => [e.soort, e.start]), [
    ['noot', 0], ['rust', 160], ['noot', 320], ['noot', 480],
  ]);
  assert.deepEqual(maat().slice(0, 3).map((e) => e.duur), [160, 160, 160]);
  assert.equal(noten().length, 3);
});

test('de punt op een triool geeft een melding', async () => {
  const gesplitst = maakTriool(maakPartituur([[noot(0, 'C'), rust(480, 1440)]]), 'n-p1-0-0');
  const { kies, tik, tekst, maat } = await opstelling([gesplitst.partijen[0].maten[0].elementen]);
  kies(0);
  tik('.');
  assert.match(tekst(), /past niet in een triool/);
  assert.equal(maat()[0].duur, 160);
});

test('verwijderen houdt de trioolgegevens en zet geen rust in een akkoord', () => {
  const triool = maakTriool(maakPartituur([[noot(0, 'C'), rust(480, 1440)]]), 'n-p1-0-0');
  const weg = verwijderElement(triool, 'n-p1-0-0');
  assert.equal(zoekElement(weg, 'n-p1-0-0').soort, 'rust');
  assert.deepEqual(zoekElement(weg, 'n-p1-0-0').tuplet, zoekElement(triool, 'n-p1-0-0').tuplet);
  const akkoord = maakPartituur([[noot(0, 'C'), noot(0, 'E', { akkoord: true }), rust(480, 1440)]]);
  assert.deepEqual(verwijderElement(akkoord, 'n-p1-0-1').partijen[0].maten[0].elementen.map((e) => e.soort), ['noot', 'rust']);
});

test('Delete op twee noten van een akkoord laat de rest van de maat heel', async () => {
  const { kies, tik, maat } = await opstelling([[noot(0, 'C'), noot(0, 'E', { akkoord: true }), noot(480, 'G'), rust(960, 960)]]);
  kies(1, 2);
  tik('Delete');
  assert.deepEqual(maat().map((e) => [e.soort, e.start]), [['noot', 0], ['rust', 480], ['rust', 960]]);
});

test('een akkoordnoot krijgt geen dubbele toonhoogte', async () => {
  const { kies, tik, noten, tekst } = await opstelling([[noot(0, 'C'), noot(0, 'C', { akkoord: true, toonhoogte: { stap: 'C', alter: 1, octaaf: 5 } }), rust(480, 1440)]]);
  kies(1);
  tik('=');
  assert.equal(noten()[1].toonhoogte.alter, 1);
  assert.match(tekst(), /staat al in het akkoord/);
});

test('legato zet een boog naar de volgende noot, over meer noten, en haalt hem weer weg', () => {
  const stuk = maakPartituur([[noot(0, 'C'), noot(480, 'D'), noot(960, 'E'), rust(1440, 480)], [noot(0, 'F'), rust(480, 1440)]]);
  const paar = zetLegato(stuk, ['n-p1-0-0']);
  assert.equal(zoekElement(paar, 'n-p1-0-0').legato.begin, true);
  assert.equal(zoekElement(paar, 'n-p1-0-1').legato.eind, true);
  const lang = zetLegato(paar, ['n-p1-0-0', 'n-p1-0-1', 'n-p1-1-0']);
  assert.equal(zoekElement(lang, 'n-p1-0-1').legato.eind, false);
  assert.equal(zoekElement(lang, 'n-p1-1-0').legato.eind, true);
  const weg = zetLegato(lang, ['n-p1-0-0']);
  assert.equal(zoekElement(weg, 'n-p1-0-0').legato.begin, false);
  assert.equal(zoekElement(weg, 'n-p1-1-0').legato.eind, false);
  assert.throws(() => zetLegato(stuk, ['n-p1-1-0']), /geen volgende noot/);
});

test('de legatoknop en l maken een legatoboog, de boogknop heet Overbinding', async () => {
  const { kies, tik, knop, noten } = await opstelling([[noot(0, 'C'), noot(480, 'D'), rust(960, 960)]]);
  kies(0);
  assert.ok(knop('Legatoboog (L)'));
  assert.ok(knop('Overbinding'));
  tik('l');
  assert.equal(noten()[0].legato.begin, true);
  assert.equal(noten()[0].overbinding.begin, false);
});

test('n begint bij de gekozen noot als er geen maat gekozen is', async () => {
  const { app, tik, kies, noten } = await opstelling();
  tik('n', '4', 'c', 'd', 'Escape');
  app.meld('kies-maat', { maat: null });
  kies(1);
  tik('n', '4', 'e');
  assert.deepEqual(noten().map((noot) => noot.toonhoogte.stap), ['C', 'E']);
});

async function tweePartijen() {
  const start = await opstelling();
  const tweede = maakPartituur([[noot(0, 'G', { duur: 1920 })], heleRust()]).partijen[0];
  start.app.stand.partituur.partijen.push({ ...tweede, id: 'p2', naam: 'Trombone' });
  const stappen = (partij, maat) => start.app.stand.partituur.partijen[partij].maten[maat].elementen
    .map((element) => element.toonhoogte?.stap ?? 'rust');
  return { ...start, stappen };
}

test('kopiëren en plakken gebruikt de partij waarin de maat gekozen is', async () => {
  const { app, ctrl, stappen, tekst } = await tweePartijen();
  app.meld('kies-maat', { maat: 0, partijId: 'p2' });
  assert.match(tekst(), /Maat 1 gekozen in Trombone/);
  ctrl('c');
  app.meld('kies-maat', { maat: 1, partijId: 'p2' });
  ctrl('v');
  assert.deepEqual([stappen(0, 1), stappen(1, 1)], [['rust'], ['G']]);
});

test('een maat uit de ene partij plak je op de maat in de andere partij', async () => {
  const { app, ctrl, klik, stappen } = await tweePartijen();
  app.meld('kies-maat', { maat: 0, partijId: 'p2' });
  ctrl('c');
  app.meld('kies-maat', { maat: 1, partijId: 'p1' });
  klik('Plak de gekopieerde maten op de gekozen maat');
  assert.deepEqual([stappen(0, 1), stappen(1, 1)], [['G'], ['rust']]);
});

test('de sleutel geldt voor de partij waarin de maat gekozen is', async () => {
  const { app, knop } = await tweePartijen();
  app.meld('kies-maat', { maat: 1, partijId: 'p2' });
  const menu = knop('Sleutel vanaf de gekozen maat');
  menu.value = 'F/4';
  menu.luisteraars.change();
  const [eerste, tweede] = app.stand.partituur.partijen.map((partij) => JSON.stringify(partij));
  assert.equal(eerste.includes('"teken":"F"'), false);
  assert.equal(tweede.includes('"teken":"F"'), true);
});

test('een letter volgt de voortekening en een voorteken eerder in de maat', async () => {
  const { app, tik, noten } = await opstelling();
  for (const maat of app.stand.partituur.partijen[0].maten) maat.toonsoort = { kwinten: 2, modus: 'majeur' };
  tik('n', '4', 'f', 'g', 'c');
  assert.deepEqual([...noten(), ...noten(1)].map((noot) => noot.toonhoogte.alter), [1, 0, 1]);
});

test('een gekozen herstellingsteken gaat voor de voortekening en blijft in de maat gelden', async () => {
  const { app, tik, noten } = await opstelling();
  for (const maat of app.stand.partituur.partijen[0].maten) maat.toonsoort = { kwinten: 2, modus: 'majeur' };
  tik('n', '4');
  tik('f');
  noten()[0].toonhoogte.alter = 0;
  tik('f');
  assert.deepEqual(noten().map((noot) => noot.toonhoogte.alter), [0, 0]);
});

test('het toonsoortmenu geeft een transponerende partij dezelfde klinkende toonsoort', async () => {
  const { app, knop } = await tweePartijen();
  app.stand.partituur.partijen[0].instrument = { transpositie: { diatonisch: -1, chromatisch: -2 } };
  app.meld('kies-maat', { maat: 0, partijId: 'p2' });
  const menu = knop('Toonsoort vanaf de gekozen maat');
  menu.value = '0';
  menu.luisteraars.change();
  assert.deepEqual(app.stand.partituur.partijen.map((partij) => partij.maten[0].toonsoort.kwinten), [2, 0]);
});
