// De hele testset in een keer meten en vergelijken met een vorige meting. Alle <naam>-pN.pgm in de map vormen per naam een stuk
// (bladzijden op nummer). De stukken lopen tegelijk, elk in een eigen proces, op hoogstens de helft van de kernen. Per stuk:
// maten, foute maatduur (zoals maatduur.mjs), lege maten (zonder noot of rust) en noten, zodat "minder fout" doordat er noten
// wegvallen opvalt. HERK (zie pijplijn.mjs) werkt hier ook.
// --stukken meet alleen die namen (vergelijken en totaal ook), --tegelijk zet een lager maximum als er meer op de pc loopt.
// Gebruik: node automatisering/herkenning-meting/testset.mjs <map> [--vorige <json>] [--uit <json>] [--stukken a,b] [--tegelijk 4]
import { execFile } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GEBRUIK = 'Gebruik: node automatisering/herkenning-meting/testset.mjs <map> [--vorige <json>] [--uit <json>] [--stukken a,b] [--tegelijk 4]';
export const GETALLEN = ['maten', 'fouteMaten', 'legeMaten', 'noten'];

// Bestandsnamen tot stukken: [{ naam, bladen }], stukken op naam en bladen op bladnummer (p2 voor p10). Andere bestanden
// tellen niet mee.
export function groepeer(bestanden) {
  const stukken = new Map();
  for (const bestand of bestanden) {
    const [, naam, nummer] = bestand.match(/^(.+)-p(\d+)\.pgm$/i) ?? [];
    if (!naam) continue;
    if (!stukken.has(naam)) stukken.set(naam, []);
    stukken.get(naam).push({ bestand, nummer: Number(nummer) });
  }
  return [...stukken.keys()].sort().map((naam) => ({
    naam,
    bladen: stukken.get(naam).sort((a, b) => a.nummer - b.nummer).map((blad) => blad.bestand),
  }));
}

// De metingen van nu ({ naam: uitkomst }) naast de vorige. Per stuk een rij met de uitkomst, het verschil met vorige (null als er
// niets te vergelijken is) en een status: 'nieuw', 'weg', 'mislukt' of ''. Het totaal telt de gelukte stukken; het verschil in
// het totaal alleen de stukken die in beide metingen gelukt zijn.
export function vergelijk(nu, vorige = null) {
  const nul = () => Object.fromEntries(GETALLEN.map((veld) => [veld, 0]));
  const totaal = nul();
  const totaalVerschil = vorige ? nul() : null;
  const namen = [...new Set([...Object.keys(nu), ...Object.keys(vorige ?? {})])].sort();
  const rijen = namen.map((naam) => {
    const uitkomst = nu[naam] ?? null;
    const oud = vorige?.[naam] ?? null;
    if (!uitkomst) return { naam, uitkomst: oud, verschil: null, status: 'weg' };
    if (uitkomst.mislukt) return { naam, uitkomst, verschil: null, status: 'mislukt' };
    for (const veld of GETALLEN) totaal[veld] += uitkomst[veld];
    if (!oud || oud.mislukt) return { naam, uitkomst, verschil: null, status: vorige ? 'nieuw' : '' };
    const verschil = Object.fromEntries(GETALLEN.map((veld) => [veld, uitkomst[veld] - oud[veld]]));
    for (const veld of GETALLEN) totaalVerschil[veld] += verschil[veld];
    return { naam, uitkomst, verschil, status: '' };
  });
  return { rijen, totaal, totaalVerschil };
}

export function tabel({ rijen, totaal, totaalVerschil }) {
  const kop = ['stuk', 'maten', 'foute maatduur', 'lege maten', 'noten'];
  const cel = (getallen, verschil, veld) => {
    const d = verschil?.[veld];
    return `${getallen[veld]}${d ? ` (${d > 0 ? '+' : ''}${d})` : ''}`;
  };
  const regels = rijen.map(({ naam, uitkomst, verschil, status }) => {
    if (status === 'mislukt') return [naam, `mislukt: ${uitkomst.mislukt}`];
    if (status === 'weg') return [naam, 'niet meer in de map'];
    const overgeslagen = uitkomst.overgeslagen ? `${uitkomst.overgeslagen} blad overgeslagen` : '';
    return [naam, ...GETALLEN.map((veld) => cel(uitkomst, verschil, veld)), [status, overgeslagen].filter(Boolean).join(', ')];
  });
  const alles = [kop, ...regels, ['totaal', ...GETALLEN.map((veld) => cel(totaal, totaalVerschil, veld))]];
  // Een melding (twee cellen) mag de kolommen niet breder maken.
  const breed = kop.map((_, i) => Math.max(...alles.filter((r) => i === 0 || r.length > 2).map((r) => r[i]?.length ?? 0)));
  return alles.map((r) => r.map((tekst, i) => {
    if (i === 0) return tekst.padEnd(breed[0]);
    return r.length > 2 && i < kop.length ? tekst.padStart(breed[i]) : tekst;
  }).join('  ').trimEnd()).join('\n');
}

// Een stuk meten (in het eigen proces).
async function meet(paden) {
  const { meetStuk } = await import('./pijplijn.mjs');
  const { partituur, meldingen, overgeslagen } = meetStuk(paden);
  const maten = partituur.partijen.flatMap((partij) => partij.maten);
  return {
    maten: partituur.partijen[0]?.maten.length ?? 0,
    fouteMaten: meldingen.length,
    legeMaten: maten.filter((maat) => !maat.elementen.some((e) => e.soort === 'noot' || e.soort === 'rust')).length,
    noten: maten.reduce((som, maat) => som + maat.elementen.filter((e) => e.soort === 'noot').length, 0),
    overgeslagen: overgeslagen.length,
  };
}

function meetInProces(paden) {
  return new Promise((klaar) => {
    const argumenten = [fileURLToPath(import.meta.url), '--stuk', ...paden];
    execFile(process.execPath, argumenten, { maxBuffer: 16 * 1024 * 1024 }, (fout, uit, meldingen) => {
      try {
        if (fout) throw fout;
        klaar(JSON.parse(uit.trim().split('\n').pop()));
      } catch (e) {
        const regel = meldingen.split('\n').find((r) => /Error/.test(r)) ?? e.message;
        klaar({ mislukt: regel.trim() });
      }
    });
  });
}

// Alleen de gekozen stukken (een lijst met komma's), of alles.
export function kiesStukken(alle, stukken) {
  if (stukken === undefined) return alle;
  const gekozen = stukken.split(',');
  const onbekend = gekozen.find((naam) => !alle.some((stuk) => stuk.naam === naam));
  if (onbekend !== undefined) throw new Error(`Geen stuk met de naam ${onbekend}`);
  return alle.filter((stuk) => gekozen.includes(stuk.naam));
}

// Het aantal processen tegelijk: de helft van de kernen, of minder als dat gevraagd is.
export function leesTegelijk(waarde, hoogstens) {
  if (waarde === undefined) return Math.max(1, hoogstens);
  if (!/^[1-9]\d*$/.test(waarde)) throw new Error(`--tegelijk moet een heel getal vanaf 1 zijn, niet ${waarde}`);
  return Math.max(1, Math.min(hoogstens, Number(waarde)));
}

async function hoofd(argumenten) {
  const opties = {};
  const rest = [];
  for (let i = 0; i < argumenten.length; i += 1) {
    if (['--vorige', '--uit', '--stukken', '--tegelijk'].includes(argumenten[i])) {
      if (!argumenten[i + 1]) throw new Error(GEBRUIK);
      opties[argumenten[i].slice(2)] = argumenten[i += 1];
    } else rest.push(argumenten[i]);
  }
  if (rest.length !== 1) throw new Error(GEBRUIK);
  const [map] = rest;
  const stukken = kiesStukken(groepeer(readdirSync(map)), opties.stukken);
  const tegelijk = leesTegelijk(opties.tegelijk, Math.floor(availableParallelism() / 2));
  if (!stukken.length) throw new Error(`Geen <naam>-pN.pgm gevonden in ${map}`);
  // Eerst lezen: --uit mag hetzelfde bestand zijn als --vorige.
  const bewaard = opties.vorige ? JSON.parse(readFileSync(opties.vorige, 'utf8')).stukken : null;
  const isGekozen = ([naam]) => !opties.stukken || stukken.some((stuk) => stuk.naam === naam);
  const vorige = bewaard && Object.fromEntries(Object.entries(bewaard).filter(isGekozen));
  const begin = Date.now();
  const nu = {};
  // De langste stukken eerst, dan staat er aan het eind niet een groot stuk alleen te lopen.
  const wachtrij = [...stukken].sort((a, b) => b.bladen.length - a.bladen.length);
  await Promise.all(Array.from({ length: tegelijk }, async () => {
    for (let stuk = wachtrij.shift(); stuk; stuk = wachtrij.shift()) {
      nu[stuk.naam] = await meetInProces(stuk.bladen.map((bestand) => join(map, bestand)));
    }
  }));
  console.log(tabel(vergelijk(nu, vorige)));
  console.log(`${stukken.length} ${stukken.length === 1 ? 'stuk' : 'stukken'} in ${Math.round((Date.now() - begin) / 1000)} s`);
  if (opties.uit) {
    // Bij --stukken blijven de uitkomsten van de andere stukken uit --vorige staan.
    const overige = Object.entries(bewaard ?? {}).filter((stuk) => !isGekozen(stuk));
    const gesorteerd = Object.fromEntries([...overige, ...stukken.map(({ naam }) => [naam, nu[naam]])].sort(([a], [b]) => (a < b ? -1 : 1)));
    writeFileSync(opties.uit, `${JSON.stringify({ stukken: gesorteerd }, null, 2)}\n`);
  }
  if (Object.values(nu).some((uitkomst) => uitkomst.mislukt)) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argumenten = process.argv.slice(2);
  if (argumenten[0] === '--stuk') console.log(JSON.stringify(await meet(argumenten.slice(1))));
  else {
    await hoofd(argumenten).catch((fout) => {
      console.error(fout.message);
      process.exitCode = 1;
    });
  }
}
