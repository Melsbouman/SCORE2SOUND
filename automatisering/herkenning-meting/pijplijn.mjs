// De eigen herkenning (app/src/herkenning) op één bladzijde, voor de metingen in deze map. Leest een PGM-bestand (grijs,
// zoals teken.py het maakt) en geeft per balk de balkkop, nootkoppen met duur, voortekens, maten en rusten.
// herken volgt herkenPagina uit keten.mjs (dezelfde stappen als de herkenning in de browser); bouwModel en meetStuk zetten eerst
// een liggende scan rechtop, zoals herkenPartituur.
// Met de omgevingsvariabele HERK kan een andere map met herkenningsmodules gemeten worden (bijvoorbeeld main naast een
// werkkopie): HERK=C:/andere/app/src/herkenning node ... HERK moet naar een map met keten.mjs wijzen.
import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { herstelHerkenning } from '../../app/src/model/herstel.mjs';
import { vulRustGaten } from '../../app/src/model/rustgaten.mjs';
import { herstelTriolen } from '../../app/src/model/triolenherstel.mjs';
import { herstelMaatduur } from '../../app/src/model/maatduurherstel.mjs';
import { controleerMaatduur } from '../../app/src/controle/maatduur.mjs';

const HERK = process.env.HERK || fileURLToPath(new URL('../../app/src/herkenning', import.meta.url));
const laad = (naam) => import(pathToFileURL(`${HERK}/${naam}`).href);
const { herkenPagina } = await laad('keten.mjs');
// Oudere versies hebben nog geen opbouw.
const optioneel = async (naam) => { try { return await laad(naam); } catch (fout) { if (String(fout).includes('Cannot find')) return null; throw fout; } };
const opbouw = await optioneel('opbouw.mjs');
// Oudere versies zetten nog geen liggende scans rechtop.
const rechtop = await optioneel('rechtop.mjs');

export function leesPgm(pad) {
  const buffer = readFileSync(pad);
  let plek = 0;
  const velden = [];
  const wit = (c) => c === 9 || c === 10 || c === 13 || c === 32;
  while (velden.length < 4) {
    while (wit(buffer[plek])) plek += 1;
    if (buffer[plek] === 35) { while (buffer[plek] !== 10) plek += 1; continue; }
    let veld = '';
    while (!wit(buffer[plek])) veld += String.fromCharCode(buffer[plek++]);
    velden.push(veld);
  }
  plek += 1;
  const [, breedte, hoogte] = velden.map(Number);
  return { breedte, hoogte, pixels: new Uint8Array(buffer.subarray(plek, plek + breedte * hoogte)) };
}

function herkenGrijs(grijs) {
  const begin = Date.now();
  const uitkomst = herkenPagina(grijs);
  return { ...uitkomst, tijd: Date.now() - begin };
}

export function herken(pad) {
  return herkenGrijs(leesPgm(pad));
}

// De bladzijden van een stuk zoals herkenPartituur in keten.mjs ze herkent: een liggende scan eerst rechtop zetten (en zo nodig
// in twee bladzijden knippen), een bladzijde waar de herkenning op vastloopt overslaan, en alleen bladen met notenbalken houden.
export function herkenBladen(paden) {
  const paginas = [];
  const overgeslagen = [];
  let opschuiving = 0;
  paden.forEach((pad, i) => {
    const grijs = leesPgm(pad);
    let delen;
    try {
      delen = rechtop ? rechtop.zetRechtop(grijs) : [grijs];
    } catch {
      delen = [grijs];
    }
    delen.forEach((deel, j) => {
      const blad = i + 1 + opschuiving + j;
      try {
        const r = herkenGrijs(deel);
        if (!r.raster?.balken?.length) return;
        paginas.push({ blad, breedte: r.breedte, hoogte: r.hoogte, raster: r.raster, schaal: r.schaal, maten: r.maten, balkkoppen: r.balkkoppen,
          noten: r.noten, voortekens: r.voortekens, rusten: r.rusten, aantallen: r.aantallen, triolen: r.triolen, hokjes: r.hokjes, systemen: r.systemen });
      } catch (fout) {
        overgeslagen.push({ blad, reden: fout.message });
      }
    });
    opschuiving += delen.length - 1;
  });
  return { paginas, overgeslagen };
}

// Het muziekmodel (opbouw.mjs) uit een of meer bladzijden (PGM-paden, in volgorde).
export function bouwModel(paden, opties = {}) {
  return bouwMetBladen(paden, opties).partituur;
}

function bouwMetBladen(paden, { titel = '', metLezing = false } = {}) {
  if (!opbouw) throw new Error('opbouw.mjs ontbreekt in deze versie van de herkenning');
  const { paginas, overgeslagen } = herkenBladen(paden);
  for (const { blad, reden } of overgeslagen) console.error(`Blad ${blad} overgeslagen: ${reden}`);
  return { partituur: opbouw.bouwPartituur(paginas, { titel, metLezing }), overgeslagen };
}

// Een stuk meten: het model met de herstelketen erachter, en de maten waarvan de duur niet klopt. Anders dan de app vult dit de
// lege maten niet met een hele rust: daarna zou een weggevallen maat niet meer als fout tellen.
export function meetStuk(paden) {
  const model = bouwMetBladen(paden, { metLezing: true });
  const metTriolen = herstelTriolen(vulRustGaten(herstelHerkenning(model.partituur)).partituur).partituur;
  const partituur = process.env.GEEN_MAATDUUR ? metTriolen : herstelMaatduur(metTriolen).partituur;
  return { partituur, meldingen: controleerMaatduur(partituur), overgeslagen: model.overgeslagen };
}
