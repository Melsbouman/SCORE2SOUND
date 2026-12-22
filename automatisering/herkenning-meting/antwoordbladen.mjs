// Testbladen met een exact antwoord. Maakt uit MusicXML (eigen gegenereerde muziek met een vast zaad, of --muziek <bestand>)
// bladen van één partij met Verovio, in elk muzieklettertype dat Verovio meelevert, als PGM op 150, 200 en 300 dpi, schoon en
// als nagemaakte scan (ruis, kleine draaiing, vaagheid). Herkent ze met de keten uit pijplijn.mjs en vergelijkt noot voor noot.
// Gebruik: node automatisering/herkenning-meting/antwoordbladen.mjs [--uit <json>] [--vorige <json>] [--map <map>]
//   [--muziek <musicxml>] [--lettertype <namen>] [--dpi <waarden>]
// Vraagt python met pymupdf en Pillow (omgevingsvariabele PYTHON voor een andere python). HERK (zie pijplijn.mjs) werkt hier ook.
import { execFile } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism, tmpdir } from 'node:os';
import { basename, dirname, extname, join, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { leesMusicXML } from '../../app/src/musicxml/lezen.mjs';
import { STUKKEN, VELDEN, maakMusicXML, vergelijkPartituren } from './antwoordmuziek.mjs';

const GEBRUIK = 'Gebruik: node automatisering/herkenning-meting/antwoordbladen.mjs [--uit <json>] [--vorige <json>] [--map <map>] [--muziek <musicxml>] [--lettertype <namen>] [--dpi <waarden>]';
export const LETTERTYPEN = ['Leipzig', 'Bravura', 'Gootville', 'Leland', 'Petaluma'];
const DPI = [150, 200, 300];
const HIER = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HIER, '../..');
const uitvoer = promisify(execFile);

// Verovio en pdfkit komen uit de app; deze map heeft geen eigen node_modules.
const eis = createRequire(join(REPO, 'app/package.json'));

async function maakToolkit() {
  const map = dirname(eis.resolve('verovio'));
  const [{ default: maakModule }, { VerovioToolkit }] = await Promise.all([
    import(pathToFileURL(join(map, 'verovio-module.mjs')).href),
    import(pathToFileURL(join(map, 'verovio.mjs')).href),
  ]);
  return new VerovioToolkit(await maakModule());
}

// A4 met een notenbalk van ongeveer 7 mm hoog, zoals een gedrukte partij.
async function maakPdf(toolkit, musicxml, lettertype, pad) {
  toolkit.setOptions({ font: lettertype, pageWidth: 2100, pageHeight: 2970, scale: 100, breaks: 'auto', header: 'none', footer: 'none' });
  if (!toolkit.loadData(musicxml)) throw new Error(`Verovio kan de MusicXML niet lezen (${lettertype})`);
  const PDFDocument = eis('pdfkit');
  const svgNaarPdf = eis('svg-to-pdfkit');
  const doc = new PDFDocument({ size: 'A4', margin: 0 });
  const stroom = doc.pipe(createWriteStream(pad));
  const klaar = new Promise((goed, mis) => { stroom.on('finish', goed); stroom.on('error', mis); });
  for (let p = 1; p <= toolkit.getPageCount(); p += 1) {
    if (p > 1) doc.addPage();
    // Zoals export/pdf.mjs: lijnen zonder eigen kleur krijgen die van svg-to-pdfkit niet vanzelf.
    const svg = toolkit.renderToSVG(p).replace(/<(path|rect|ellipse|polygon|polyline)\b([^>]*\bstroke-width="[^"]*"[^>]*?)(\/?)>/g,
      (tag, naam, rest, slot) => `<${naam}${/\sfill=/.test(rest) ? '' : ' fill="none"'}${/\sstroke=/.test(rest) ? '' : ' stroke="#000000"'}${rest}${slot}>`);
    svgNaarPdf(doc, svg, 0, 0, { width: doc.page.width, height: doc.page.height, assumePt: true, preserveAspectRatio: 'xMinYMin meet' });
  }
  doc.end();
  await klaar;
}

// Een blad: naar PGM, herkennen en vergelijken (in het eigen proces).
async function meetBlad({ pdf, xml, map, naam, dpi, zaad }) {
  const argumenten = ['-I', join(HIER, 'antwoordbladen-render.py'), pdf, map, naam, String(dpi), ...(zaad ? ['--vuil', String(zaad)] : [])];
  const { stdout } = await uitvoer(process.env.PYTHON || 'python', argumenten);
  const bladen = stdout.split(/\r?\n/).filter(Boolean);
  const { meetStuk } = await import('./pijplijn.mjs');
  const { partituur, overgeslagen } = meetStuk(bladen);
  return { ...vergelijkPartituren(leesMusicXML(readFileSync(xml, 'utf8')), partituur), overgeslagen: overgeslagen.length };
}

async function meetInProces(opdracht) {
  try {
    const { stdout } = await uitvoer(process.execPath, [fileURLToPath(import.meta.url), '--blad', JSON.stringify(opdracht)], { maxBuffer: 16 * 1024 * 1024 });
    return JSON.parse(stdout.trim().split('\n').pop());
  } catch (e) {
    const regel = String(e.stderr ?? '').split('\n').find((r) => /Error/.test(r)) ?? e.message;
    return { mislukt: regel.trim() };
  }
}

// De uitkomsten van de losse bladen bij elkaar opgeteld, per lettertype, resolutie en variant.
export function telOp(uitkomsten) {
  const rijen = {};
  for (const { sleutel, uitkomst } of uitkomsten) {
    const rij = (rijen[sleutel] ??= { ...Object.fromEntries(VELDEN.map((veld) => [veld, 0])), mislukt: 0 });
    if (uitkomst.mislukt) { rij.mislukt += 1; continue; }
    for (const veld of VELDEN) rij[veld] += uitkomst.telling[veld];
  }
  return rijen;
}

const KOLOMMEN = [
  ['noten goed', (r) => `${r.goed}/${r.noten}`, 'goed'],
  ['toonhoogte', (r) => r.hoogte, 'hoogte'],
  ['voorteken', (r) => r.voorteken, 'voorteken'],
  ['duur', (r) => r.duur, 'duur'],
  ['gemist', (r) => r.gemist, 'gemist'],
  ['extra', (r) => r.extra, 'extra'],
  ['tekens goed', (r) => `${r.tekensGoed}/${r.tekens}`, 'tekensGoed'],
  ['rusten goed', (r) => `${r.rustGoed}/${r.rusten}`, 'rustGoed'],
  ['rust duur', (r) => r.rustDuur, 'rustDuur'],
  ['rust gemist', (r) => r.rustGemist, 'rustGemist'],
  ['rust extra', (r) => r.rustExtra, 'rustExtra'],
  ['maten', (r) => `${r.matenGelezen}/${r.maten}`, 'matenGelezen'],
  ['maatsoort fout', (r) => r.maatsoortFout, 'maatsoortFout'],
  ['voortekening fout', (r) => r.toonsoortFout, 'toonsoortFout'],
];

// Tabel met een rij per blad en een totaal; met een vorige meting staat het verschil erachter.
export function tabel(rijen, vorige = null) {
  const som = (lijst) => Object.fromEntries([...VELDEN, 'mislukt'].map((veld) => [veld, lijst.reduce((s, r) => s + (r?.[veld] ?? 0), 0)]));
  const namen = Object.keys(rijen);
  const regel = (naam, r, oud) => [naam, ...KOLOMMEN.map(([, tekst, veld]) => {
    const d = oud ? r[veld] - oud[veld] : 0;
    return `${tekst(r)}${d ? ` (${d > 0 ? '+' : ''}${d})` : ''}`;
  }), [vorige && !oud ? 'nieuw' : '', r.mislukt ? `${r.mislukt} mislukt` : ''].filter(Boolean).join(', ')];
  const gedeeld = namen.filter((naam) => vorige?.[naam]);
  const alles = [
    ['blad', ...KOLOMMEN.map(([kop]) => kop), ''],
    ...namen.map((naam) => regel(naam, rijen[naam], vorige?.[naam])),
    ['totaal', ...regel('', som(Object.values(rijen)), null).slice(1, -1), ''],
  ];
  // Het verschil in het totaal telt alleen de bladen die in beide metingen zitten.
  if (gedeeld.length) {
    const nu = som(gedeeld.map((naam) => rijen[naam]));
    const oud = som(gedeeld.map((naam) => vorige[naam]));
    alles.push(['verschil', ...KOLOMMEN.map(([, , veld]) => `${nu[veld] > oud[veld] ? '+' : ''}${nu[veld] - oud[veld]}`), '']);
  }
  const breed = alles[0].map((_, i) => Math.max(...alles.map((r) => r[i].length)));
  return alles.map((r) => r.map((tekst, i) => (i === 0 ? tekst.padEnd(breed[i]) : tekst.padStart(breed[i]))).join('  ').trimEnd()).join('\n');
}

export function vaakste(uitkomsten, aantal = 15) {
  const totaal = {};
  for (const { uitkomst } of uitkomsten) {
    for (const [fout, n] of Object.entries(uitkomst.fouten ?? {})) totaal[fout] = (totaal[fout] ?? 0) + n;
  }
  return Object.entries(totaal).sort((a, b) => b[1] - a[1]).slice(0, aantal);
}

export function buitenRepo(map) {
  const weg = relative(REPO, resolve(map));
  return weg === '..' || weg.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`) || isAbsolute(weg);
}

async function hoofd(argumenten) {
  const opties = {};
  for (let i = 0; i < argumenten.length; i += 2) {
    const [, naam] = argumenten[i].match(/^--(uit|vorige|map|muziek|lettertype|dpi)$/) ?? [];
    if (!naam || !argumenten[i + 1]) throw new Error(GEBRUIK);
    opties[naam] = argumenten[i + 1];
  }
  const map = resolve(opties.map ?? join(tmpdir(), 'score2sound-antwoordbladen'));
  if (!buitenRepo(map)) throw new Error('De bladen horen buiten het repo te staan: kies een andere --map');
  mkdirSync(map, { recursive: true });
  const lettertypen = opties.lettertype?.split(',') ?? LETTERTYPEN;
  const resoluties = opties.dpi?.split(',').map(Number) ?? DPI;
  // Eerst lezen: --uit mag hetzelfde bestand zijn als --vorige.
  const vorige = opties.vorige ? JSON.parse(readFileSync(opties.vorige, 'utf8')).stukken : null;
  const muziek = opties.muziek
    ? [{ naam: basename(opties.muziek, extname(opties.muziek)), tekst: readFileSync(opties.muziek, 'utf8') }]
    : STUKKEN.map((stuk) => ({ naam: stuk.naam, tekst: maakMusicXML(stuk) }));

  const begin = Date.now();
  const toolkit = await maakToolkit();
  const opdrachten = [];
  for (const { naam, tekst } of muziek) {
    const xml = join(map, `${naam}.musicxml`);
    writeFileSync(xml, tekst);
    for (const lettertype of lettertypen) {
      const pdf = join(map, `${naam}-${lettertype}.pdf`);
      await maakPdf(toolkit, tekst, lettertype, pdf);
      for (const dpi of resoluties) {
        for (const vuil of [false, true]) {
          const variant = vuil ? 'scan' : 'schoon';
          opdrachten.push({
            sleutel: `${lettertype} ${dpi} ${variant}`,
            blad: `${naam} ${lettertype} ${dpi} ${variant}`,
            opdracht: { pdf, xml, map, naam: `${naam}-${lettertype}-${dpi}-${variant}`, dpi, zaad: vuil ? opdrachten.length + 1 : 0 },
          });
        }
      }
    }
  }

  const uitkomsten = new Array(opdrachten.length);
  // Grote bladen eerst, dan staat er aan het eind niet een langzaam blad alleen te lopen.
  const wachtrij = opdrachten.map((o, i) => [o, i]).sort((a, b) => b[0].opdracht.dpi - a[0].opdracht.dpi);
  const tegelijk = Math.max(1, Math.floor(availableParallelism() / 2));
  await Promise.all(Array.from({ length: tegelijk }, async () => {
    for (let volgende = wachtrij.shift(); volgende; volgende = wachtrij.shift()) {
      const [{ sleutel, blad, opdracht }, i] = volgende;
      uitkomsten[i] = { sleutel, blad, uitkomst: await meetInProces(opdracht) };
    }
  }));

  const rijen = telOp(uitkomsten);
  console.log(tabel(rijen, vorige));
  console.log('\nVaakste fouten:');
  for (const [fout, n] of vaakste(uitkomsten)) console.log(`${String(n).padStart(6)}  ${fout}`);
  const mislukt = uitkomsten.filter((u) => u.uitkomst.mislukt);
  for (const { blad, uitkomst } of mislukt) console.log(`mislukt: ${blad}: ${uitkomst.mislukt}`);
  console.log(`\n${opdrachten.length} bladen in ${Math.round((Date.now() - begin) / 1000)} s; bestanden in ${map}`);
  if (opties.uit) writeFileSync(opties.uit, `${JSON.stringify({ stukken: rijen, bladen: uitkomsten }, null, 2)}\n`);
  if (mislukt.length) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argumenten = process.argv.slice(2);
  if (argumenten[0] === '--blad') console.log(JSON.stringify(await meetBlad(JSON.parse(argumenten[1]))));
  else {
    await hoofd(argumenten).catch((fout) => {
      console.error(fout.message);
      process.exitCode = 1;
    });
  }
}
