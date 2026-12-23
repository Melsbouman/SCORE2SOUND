// Grijze bladzijden voor de herkenning uit een pdf of uit een losse foto of afbeelding. Werkt in de browser en in Node: een
// JPEG of PNG ontcijferen doet de aanroeper (`ontcijfer(bytes, type, { foto })` geeft { breedte, hoogte, pixels } in grijs); in
// de browser met createImageBitmap en een OffscreenCanvas.
// Van een gescande bladzijde nemen we de beelden; een digitale bladzijde (lijnen en lettertekens) tekent pdfteken.mjs zelf.
// Is er geen van beide, dan geeft het een fout met `code: 'geen-beelden'`, zodat de app kan terugvallen op de server.
import { openPdf } from '../pdf/lezer.mjs';
import { beeldenOpPagina } from '../pdf/beelden.mjs';
import { tekenPagina, telTekenwerk } from './pdfteken.mjs';

// Breder dan dit (pixels) verkleint de herkenning eerst: sneller, en de stappen werken vanaf ongeveer 8 pixels per lijnafstand.
export const MAX_BREEDTE = 2600;
// Net als de server: hooguit 40 bladzijden per keer.
export const MAX_BLADEN = 40;

export function isPdf(bytes) {
  return bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d;
}

function fout(tekst, code) {
  const uit = new Error(tekst);
  uit.code = code;
  return uit;
}

// Een reeks bladzijden uit tekst als "1-3, 5", "1-4 7" of "3-1" (leeg is alles), voor `van` bladzijden. Bladzijden die er niet
// zijn vallen weg; staat er wel iets maar bestaat niets ervan, dan is de lijst leeg.
export function leesBladReeks(tekst, van) {
  const gekozen = new Set();
  const delen = String(tekst ?? '').split(/[\s,;]+/).filter(Boolean);
  for (const deel of delen) {
    let [begin, eind] = deel.split('-').map((getal) => Number.parseInt(getal, 10));
    if (!Number.isFinite(begin)) continue;
    if (!Number.isFinite(eind)) eind = begin;
    if (eind < begin) [begin, eind] = [eind, begin];
    for (let nummer = Math.max(1, begin); nummer <= Math.min(van, eind); nummer += 1) gekozen.add(nummer);
  }
  if (!delen.length) return Array.from({ length: van }, (_, i) => i + 1);
  return [...gekozen].sort((a, b) => a - b);
}

// Verkleinen met een geheel getal (het gemiddelde van elk blok), tot hooguit maxBreedte breed.
export function verklein(grijs, maxBreedte = MAX_BREEDTE) {
  const factor = Math.ceil(grijs.breedte / maxBreedte);
  if (factor <= 1) return grijs;
  const breedte = Math.floor(grijs.breedte / factor);
  const hoogte = Math.floor(grijs.hoogte / factor);
  const pixels = new Uint8Array(breedte * hoogte);
  for (let y = 0; y < hoogte; y += 1) {
    for (let x = 0; x < breedte; x += 1) {
      let som = 0;
      for (let dy = 0; dy < factor; dy += 1) {
        const rij = (y * factor + dy) * grijs.breedte + x * factor;
        for (let dx = 0; dx < factor; dx += 1) som += grijs.pixels[rij + dx];
      }
      pixels[y * breedte + x] = Math.round(som / (factor * factor));
    }
  }
  return { breedte, hoogte, pixels };
}

// Een bladzijde een kwart, half of driekwart slag met de klok mee draaien (de /Rotate van een pdf-bladzijde).
export function draai(grijs, graden) {
  const slag = ((Math.round(graden / 90) % 4) + 4) % 4;
  if (!slag) return grijs;
  const { breedte, hoogte, pixels } = grijs;
  const nieuwBreedte = slag === 2 ? breedte : hoogte;
  const nieuwHoogte = slag === 2 ? hoogte : breedte;
  const uit = new Uint8Array(breedte * hoogte);
  for (let y = 0; y < hoogte; y += 1) {
    for (let x = 0; x < breedte; x += 1) {
      let nx;
      let ny;
      if (slag === 1) { nx = hoogte - 1 - y; ny = x; } else if (slag === 2) { nx = breedte - 1 - x; ny = hoogte - 1 - y; } else { nx = y; ny = breedte - 1 - x; }
      uit[ny * nieuwBreedte + nx] = pixels[y * breedte + x];
    }
  }
  return { breedte: nieuwBreedte, hoogte: nieuwHoogte, pixels: uit };
}

// Alle beelden van een bladzijde samen op hun plek (een scan zit soms in stroken, of in lagen: een achtergrond en een masker
// met de inkt). De plaatsing komt uit de pdf (matrix [a b c d e f]: het eenheidsvierkant van het beeld naar de bladzijde). De
// resolutie is die van het scherpste beeld, hooguit maxBreedte breed. Per pixel het gemiddelde van de beeldpixels eronder (dunne
// lijnen blijven zo zichtbaar bij verkleinen); waar beelden over elkaar vallen, wint de donkerste. Een beeld met een masker
// (masker: { breedte, hoogte, pixels, sjabloon }) komt er juist overheen, alleen waar het masker dekt; een licht
// sjabloon (wist) ook, waar het schildert (255 is doorzichtig).
export function plaatsBeelden(maat, beelden, maxBreedte = MAX_BREEDTE) {
  const [x0, y0, x1, y1] = maat;
  const paginaBreedte = Math.abs(x1 - x0) || 612;
  const paginaHoogte = Math.abs(y1 - y0) || 792;
  const zichtbaar = beelden.filter((b) => b.pixels && b.matrix && b.breedte > 0 && b.hoogte > 0);
  let schaal = Math.max(...zichtbaar.map((b) => Math.max(b.breedte, b.masker?.breedte ?? 0) / (Math.hypot(b.matrix[0], b.matrix[1]) || 1)), 1);
  schaal = Math.min(schaal, maxBreedte / paginaBreedte);
  const breedte = Math.max(1, Math.round(paginaBreedte * schaal));
  const hoogte = Math.max(1, Math.round(paginaHoogte * schaal));
  const pixels = new Uint8Array(breedte * hoogte).fill(255);
  for (const beeld of zichtbaar) {
    const [a, b, c, d, e, f] = beeld.matrix;
    const det = a * d - b * c;
    if (!det) continue;
    // Het kader van het beeld op de bladzijde (pixels van de samengestelde bladzijde, y van boven).
    const hoeken = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => [a * u + c * v + e, b * u + d * v + f]);
    const naarX = (px) => (px - x0) * schaal;
    const naarY = (py) => (y1 - py) * schaal;
    const links = Math.max(0, Math.floor(Math.min(...hoeken.map(([px]) => naarX(px)))));
    const rechts = Math.min(breedte - 1, Math.ceil(Math.max(...hoeken.map(([px]) => naarX(px)))));
    const boven = Math.max(0, Math.floor(Math.min(...hoeken.map(([, py]) => naarY(py)))));
    const onder = Math.min(hoogte - 1, Math.ceil(Math.max(...hoeken.map(([, py]) => naarY(py)))));
    // Hoeveel beeldpixels er per pixel van de bladzijde vallen (voor het gemiddelde); een afrondingsfout bij precies 1:1 telt niet.
    const masker = beeld.masker?.pixels ? beeld.masker : null;
    const fijnste = Math.max(beeld.breedte, masker?.breedte ?? 0);
    const stappen = Math.min(4, Math.max(1, Math.ceil(fijnste / (Math.hypot(a, b) * schaal) - 1e-6)));
    // Terug van de bladzijde naar het eenheidsvierkant van het beeld (u naar rechts, v naar boven): de kolom en de rij
    // daar, in het beeld en in het masker; -1 is ernaast. Bij een recht geplaatst beeld hangt de kolom alleen van x af
    // en de rij alleen van y: dan rekenen we ze vooraf uit (scheelt veel bij grote scans in lagen).
    const mb = masker?.breedte ?? 0;
    const mh = masker?.hoogte ?? 0;
    const puntX = (x, sx) => x0 + (x + (sx + 0.5) / stappen) / schaal - e;
    const puntY = (y, sy) => y1 - (y + (sy + 0.5) / stappen) / schaal - f;
    const kolomBij = (u, n) => (u < 0 || u >= 1 ? -1 : Math.min(n - 1, Math.floor(u * n)));
    const rijBij = (v, n) => (v < 0 || v >= 1 ? -1 : Math.min(n - 1, Math.floor((1 - v) * n)));
    const vooraf = (van, tot, waarde) => Int32Array.from({ length: Math.max(0, tot - van + 1) * stappen },
      (_, i) => waarde(van + Math.floor(i / stappen), i % stappen));
    const recht = !b && !c;
    const kolommen = recht && vooraf(links, rechts, (x, sx) => kolomBij((d * puntX(x, sx)) / det, beeld.breedte));
    const rijen = recht && vooraf(boven, onder, (y, sy) => rijBij((a * puntY(y, sy)) / det, beeld.hoogte));
    const maskerKolommen = recht && masker && vooraf(links, rechts, (x, sx) => kolomBij((d * puntX(x, sx)) / det, mb));
    const maskerRijen = recht && masker && vooraf(boven, onder, (y, sy) => rijBij((a * puntY(y, sy)) / det, mh));
    for (let y = boven; y <= onder; y += 1) {
      for (let x = links; x <= rechts; x += 1) {
        let som = 0;
        let aantal = 0;
        let dekking = 0;
        for (let sy = 0; sy < stappen; sy += 1) {
          for (let sx = 0; sx < stappen; sx += 1) {
            let kolom;
            let rij;
            let maskerKolom = 0;
            let maskerRij = 0;
            if (recht) {
              const tx = (x - links) * stappen + sx;
              const ty = (y - boven) * stappen + sy;
              kolom = kolommen[tx];
              rij = rijen[ty];
              if (masker) { maskerKolom = maskerKolommen[tx]; maskerRij = maskerRijen[ty]; }
            } else {
              const px = puntX(x, sx);
              const py = puntY(y, sy);
              const u = (d * px - c * py) / det;
              const v = (a * py - b * px) / det;
              kolom = kolomBij(u, beeld.breedte);
              rij = rijBij(v, beeld.hoogte);
              if (masker) { maskerKolom = kolomBij(u, mb); maskerRij = rijBij(v, mh); }
            }
            if (kolom < 0 || rij < 0) continue;
            let alfa = 1;
            if (masker) {
              const m = masker.pixels[maskerRij * mb + maskerKolom];
              alfa = (masker.sjabloon ? 255 - m : m) / 255;
            }
            const waarde = beeld.pixels[rij * beeld.breedte + kolom];
            if (beeld.wist && waarde === 255) alfa = 0;
            som += alfa * waarde;
            dekking += alfa;
            aantal += 1;
          }
        }
        const i = y * breedte + x;
        if (!masker && !beeld.wist) {
          if (aantal) {
            const waarde = Math.round(som / aantal);
            if (waarde < pixels[i]) pixels[i] = waarde;
          }
        } else if (dekking) {
          pixels[i] = Math.round((som + (aantal - dekking) * pixels[i]) / aantal);
        }
      }
    }
  }
  return { breedte, hoogte, pixels };
}

// Zoveel vlakken, lijnen en letters moet een bladzijde hebben om haar zelf te tekenen: zonder beeld weinig, met een beeld meer
// (een paginanummer of stempel op een scan), en met een beeld over bijna de hele bladzijde veel meer.
const WEINIG_TEKENWERK = 20;
const BEELD_EN_TEKENWERK = 200;
const SCAN_EN_TEKENWERK = 500;

// Deel van de bladzijde dat door beelden bedekt is (opgeteld, hooguit 1).
function bedekking(maat, beelden) {
  const [x0, y0, x1, y1] = maat;
  const pagina = Math.abs((x1 - x0) * (y1 - y0)) || 612 * 792;
  const beeld = beelden.reduce((som, { matrix }) => som + (matrix ? Math.abs(matrix[0] * matrix[3] - matrix[1] * matrix[2]) : 0), 0);
  return Math.min(1, beeld / pagina);
}

// Is de bladzijde (ook) met lijnen en letters gemaakt? Dan zelf tekenen; anders blijven de beelden van de scan zoals ze zijn.
async function isDigitaal(pdf, pagina, beelden) {
  let aantal;
  try {
    aantal = await telTekenwerk(pdf, pagina);
  } catch {
    return false;
  }
  if (!beelden.length) return aantal >= WEINIG_TEKENWERK;
  const deel = bedekking(pagina.maat, beelden);
  if (deel >= 0.8) return aantal >= SCAN_EN_TEKENWERK;
  return aantal >= BEELD_EN_TEKENWERK || (deel < 0.5 && aantal >= WEINIG_TEKENWERK);
}

// De grijze bladzijden van een bestand, één voor één (zodat er niet alles tegelijk in het geheugen staat). opties: { bladen:
// '1-3' (leeg is alles), ontcijfer(bytes, type, { foto }), voortgang(plek, aantal, blad), overslaan(blad, reden) }.
// Geeft per bladzijde { blad, breedte, hoogte, pixels }.
export async function* bladenStroom(bytes, { bladen = '', ontcijfer, voortgang = () => {}, overslaan = () => {} } = {}) {
  if (!isPdf(bytes)) {
    const type = bytes[0] === 0x89 && bytes[1] === 0x50 ? 'image/png' : 'image/jpeg';
    let grijs;
    try {
      grijs = await ontcijfer(bytes, type, { foto: true });
    } catch {
      throw fout('Dit bestand kan de herkenning in de browser niet lezen.', 'onleesbaar');
    }
    yield { blad: 1, ...verklein(grijs) };
    return;
  }
  let pdf;
  try {
    pdf = await openPdf(bytes);
  } catch {
    throw fout('Dit bestand kan de herkenning in de browser niet lezen.', 'onleesbaar');
  }
  const nummers = leesBladReeks(bladen, pdf.paginas.length);
  if (!nummers.length) throw fout(`Die bladzijden bestaan niet: deze pdf heeft er ${pdf.paginas.length}.`, 'reeks');
  if (nummers.length > MAX_BLADEN) throw fout(`Kies hooguit ${MAX_BLADEN} bladzijden per keer, bijvoorbeeld 1-10.`, 'te-veel');
  let gegeven = 0;
  // Soorten beelden die we niet konden lezen (hun filters), voor een eerlijke melding als er niets overblijft.
  const ongelezen = new Set();
  for (const [plek, nummer] of nummers.entries()) {
    voortgang(plek + 1, nummers.length, nummer);
    const pagina = pdf.paginas[nummer - 1];
    const getekend = await beeldenOpPagina(pdf, pagina);
    const beelden = getekend.filter((b) => b.soort === 'grijs' || b.soort === 'jpeg');
    const draaiing = Number(pagina.woordenboek.match(/\/Rotate\s+(-?\d+)/)?.[1] ?? 0);
    if (await isDigitaal(pdf, pagina, getekend)) {
      let blad = null;
      try {
        blad = await tekenPagina(pdf, pagina, { ontcijfer });
      } catch {
        // Lukt het tekenen niet, dan de beelden (als die er zijn).
      }
      if (blad) {
        gegeven += 1;
        yield { blad: nummer, ...draai(blad, draaiing) };
        continue;
      }
    }
    if (!beelden.length) {
      for (const beeld of getekend) ongelezen.add(beeld.filters.at(-1) ?? 'onbekend');
      overslaan(nummer, getekend.length ? 'onleesbaar beeld' : 'geen beeld');
      continue;
    }
    const grijs = [];
    for (const beeld of beelden) {
      try {
        const ontcijferd = beeld.soort === 'jpeg' ? await ontcijfer(beeld.bytes, 'image/jpeg', { foto: false }) : beeld;
        let { masker } = beeld;
        if (masker?.soort === 'jpeg') masker = { ...await ontcijfer(masker.bytes, 'image/jpeg', { foto: false }), sjabloon: false };
        grijs.push({ ...beeld, breedte: ontcijferd.breedte, hoogte: ontcijferd.hoogte, pixels: ontcijferd.pixels, masker });
      } catch {
        // Een beeld dat niet te ontcijferen is, telt niet mee.
      }
    }
    if (!grijs.length) {
      overslaan(nummer, 'onleesbaar beeld');
      continue;
    }
    gegeven += 1;
    yield { blad: nummer, ...draai(plaatsBeelden(pagina.maat, grijs), draaiing) };
  }
  if (!gegeven && ongelezen.has('JPXDecode')) {
    throw fout('De scans in deze pdf zijn opgeslagen als een bijzondere soort JPEG 2000 (JPX). Die kan de herkenning in de browser nog niet lezen.', 'jpx');
  }
  if (!gegeven && ongelezen.size) {
    throw fout('De scans in deze pdf zijn op een manier opgeslagen die de herkenning in de browser nog niet kan lezen.', 'onleesbaar');
  }
  if (!gegeven) throw fout('Op deze pdf staat geen bladzijde die de herkenning in de browser kan lezen.', 'geen-beelden');
}

// Alle grijze bladzijden van een bestand in een lijst (voor tests en kleine bestanden).
export async function grijzeBladen(bytes, opties = {}) {
  const uit = [];
  for await (const blad of bladenStroom(bytes, opties)) uit.push(blad);
  return uit;
}
