// Haalt de beelden uit een gescande pdf-pagina, als invoer voor de eigen herkenning. Draait in de browser en in Node.
// Per beeld (in de volgorde van de Do's in de inhoudsstroom): naam, afmetingen, soort, de matrix op de pagina en de gegevens.
// Soorten: 'grijs' (pixels: Uint8Array, 0 = zwart, 255 = wit), 'jpeg' (bytes: de ruwe JPEG) en 'onbekend' (filter dat we niet lezen).
// Ook beelden in een formulier (Form XObject, bij sommige scanners de hele bladzijde) tellen mee.
import { filtersVan, getallenReeks, woordenboekBij } from './lezer.mjs';
import { tokens } from './tekens.mjs';
import { decodeerG4 } from './ccitt.mjs';
import { decodeerJbig2 } from './jbig2.mjs';
import { decodeerJpx } from './jpx.mjs';
import { grijsVanCmyk, grijsVanRgb, kleurruimte } from './kleuren.mjs';

const vermenigvuldig = (a, b) => [
  a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5],
];
const EENHEID = [1, 0, 0, 1, 0, 0];

const getalIn = (tekst, sleutel, standaard) => {
  const gevonden = (tekst ?? '').match(new RegExp(`/${sleutel}\\s+(-?\\d+)`));
  return gevonden ? Number(gevonden[1]) : standaard;
};

// De PNG-voorspellers (filters 0 tot 4) per rij ongedaan maken.
export function ongedaanVoorspeller(data, kleuren, bits, kolommen) {
  const rij = Math.ceil((kleuren * bits * kolommen) / 8);
  const stap = Math.max(1, Math.ceil((kleuren * bits) / 8));
  const rijen = Math.floor(data.length / (rij + 1));
  const uit = new Uint8Array(rijen * rij);
  for (let y = 0; y < rijen; y += 1) {
    const filter = data[y * (rij + 1)];
    const van = y * (rij + 1) + 1;
    const naar = y * rij;
    for (let x = 0; x < rij; x += 1) {
      const links = x >= stap ? uit[naar + x - stap] : 0;
      const boven = y > 0 ? uit[naar - rij + x] : 0;
      const linksBoven = y > 0 && x >= stap ? uit[naar - rij + x - stap] : 0;
      let voorspeld = 0;
      if (filter === 1) voorspeld = links;
      else if (filter === 2) voorspeld = boven;
      else if (filter === 3) voorspeld = (links + boven) >> 1;
      else if (filter === 4) {
        const p = links + boven - linksBoven;
        const pa = Math.abs(p - links);
        const pb = Math.abs(p - boven);
        const pc = Math.abs(p - linksBoven);
        voorspeld = pa <= pb && pa <= pc ? links : pb <= pc ? boven : linksBoven;
      }
      uit[naar + x] = (data[van + x] + voorspeld) & 255;
    }
  }
  return uit;
}

// Een beeld van 1 bit of grijs afmaken: /Decode [1 0] keert de tinten om, en een masker (/ImageMask) schildert de plekken met
// waarde 0 in de vulkleur van dat moment; de rest blijft doorzichtig (255). Schilderen in wit wordt daarom
// 254, anders is het niet van doorzichtig te onderscheiden.
function afwerken(woordenboek, pixels, vulkleur) {
  if (/\/Decode\s*\[\s*1(\.0*)?\s+0/.test(woordenboek)) for (let i = 0; i < pixels.length; i += 1) pixels[i] = 255 - pixels[i];
  if (/\/ImageMask\s+true/.test(woordenboek)) for (let i = 0; i < pixels.length; i += 1) pixels[i] = pixels[i] < 128 ? Math.min(vulkleur, 254) : 255;
  return pixels;
}

async function leesJbig2(pdf, woordenboek, parms, data, breedte, hoogte) {
  const globals = `${parms} ${woordenboek}`.match(/\/JBIG2Globals\s+(\d+)\s+\d+\s+R/);
  const beeld = decodeerJbig2(data, globals ? await pdf.stroom(Number(globals[1])) : null);
  const pixels = new Uint8Array(breedte * hoogte).fill(255);
  for (let y = 0; y < hoogte && y < beeld.hoogte; y += 1) {
    for (let x = 0; x < breedte && x < beeld.breedte; x += 1) {
      if (beeld.pixels[y * beeld.breedte + x]) pixels[y * breedte + x] = 0;
    }
  }
  return pixels;
}

// Het beeld met zijn masker (als het er een heeft): dan bepaalt het masker waar het beeld de bladzijde bedekt. Een /SMask geeft
// per pixel de dekking (255 is dekkend); een /Mask is een sjabloon (stencil) dat schildert waar het zelf zwart is.
export async function leesBeeld(pdf, nummer, naam, matrix, vulkleur) {
  const beeld = await leesLosBeeld(pdf, nummer, naam, matrix, vulkleur);
  const verwijzing = beeld.soort === 'onbekend' ? null
    : pdf.objecten.get(nummer).woordenboek.match(/\/(SMask|Mask)\s+(\d+)\s+\d+\s+R/);
  if (!verwijzing || !pdf.objecten.has(Number(verwijzing[2]))) return beeld;
  const masker = await leesLosBeeld(pdf, Number(verwijzing[2]), naam, matrix, 0);
  if (masker.soort === 'onbekend') return beeld;
  return { ...beeld, masker: { ...masker, sjabloon: verwijzing[1] === 'Mask' } };
}

async function leesLosBeeld(pdf, nummer, naam, matrix, vulkleur) {
  const object = pdf.objecten.get(nummer);
  const woordenboek = object.woordenboek;
  const breedte = getalIn(woordenboek, 'Width', 0);
  const hoogte = getalIn(woordenboek, 'Height', 0);
  const filters = filtersVan(woordenboek);
  const uit = { naam, breedte, hoogte, soort: 'onbekend', matrix, filters };
  // Een sjabloon in een lichte kleur wist wat eronder ligt: kopieerapparaten maken zo het papier rond de inkt schoon.
  if (/\/ImageMask\s+true/.test(woordenboek) && vulkleur > 127) uit.wist = true;
  try {
    const parms = woordenboekBij(woordenboek, 'DecodeParms', pdf.objecten) ?? '';
    let rest = filters;
    let data;
    if (filters[0] === 'FlateDecode') {
      data = await pdf.stroom(nummer);
      rest = filters.slice(1);
    } else {
      data = object.ruw ?? new Uint8Array(0);
    }
    if (rest.length === 1 && rest[0] === 'DCTDecode') {
      return { ...uit, soort: 'jpeg', bytes: data };
    }
    if (rest.length === 1 && rest[0] === 'CCITTFaxDecode') {
      const kolommen = getalIn(parms, 'Columns', breedte) || breedte;
      const rijen = getalIn(parms, 'Rows', hoogte) || hoogte;
      const bron = decodeerG4(data, kolommen, rijen,
        { k: getalIn(parms, 'K', 0), uitgelijnd: /\/EncodedByteAlign\s+true/.test(parms) });
      const zwartIs1 = /\/BlackIs1\s+true/.test(parms);
      const pixels = new Uint8Array(breedte * hoogte);
      for (let y = 0; y < hoogte && y < rijen; y += 1) {
        for (let x = 0; x < breedte && x < kolommen; x += 1) {
          const zwart = bron[y * kolommen + x] === 1;
          pixels[y * breedte + x] = zwart === zwartIs1 ? 255 : 0;
        }
      }
      return { ...uit, soort: 'grijs', pixels: afwerken(woordenboek, pixels, vulkleur) };
    }
    if (rest.length === 1 && rest[0] === 'JBIG2Decode') {
      const pixels = await leesJbig2(pdf, woordenboek, parms, data, breedte, hoogte);
      return { ...uit, soort: 'grijs', pixels: afwerken(woordenboek, pixels, vulkleur) };
    }
    if (rest.length === 1 && rest[0] === 'JPXDecode') {
      // Afmetingen en kleuren staan in de codestream zelf; /ColorSpace mag bij dit filter ontbreken.
      const beeld = decodeerJpx(data);
      return { ...uit, breedte: beeld.breedte, hoogte: beeld.hoogte, soort: 'grijs', pixels: afwerken(woordenboek, beeld.grijs, vulkleur) };
    }
    if (rest.length > 0) return uit;

    const bits = getalIn(woordenboek, 'BitsPerComponent', 8);
    const masker = /\/ImageMask\s+true/.test(woordenboek);
    const ruimte = masker ? null : await kleurruimte(pdf, woordenboek);
    const tabel = ruimte?.tabel;
    const kleuren = ruimte?.kleuren ?? 1;
    // 2 en 4 bits alleen met één getal per pixel (grijs of een kleurentabel).
    if (!masker && bits !== 1 && !(ruimte && (bits === 8 || ((bits === 2 || bits === 4) && kleuren === 1)))) return uit;
    const voorspeller = getalIn(parms, 'Predictor', 1);
    if (voorspeller >= 10) {
      data = ongedaanVoorspeller(data, getalIn(parms, 'Colors', 1), getalIn(parms, 'BitsPerComponent', 8), getalIn(parms, 'Columns', 1));
    }
    const pixels = new Uint8Array(breedte * hoogte);
    if (bits < 8 || masker) {
      const breed = masker ? 1 : bits;
      const hoogste = (1 << breed) - 1;
      const rij = Math.ceil((breedte * breed) / 8);
      for (let y = 0; y < hoogte; y += 1) {
        for (let x = 0; x < breedte; x += 1) {
          const bit = x * breed;
          const waarde = ((data[y * rij + (bit >> 3)] ?? 0) >> (8 - breed - (bit & 7))) & hoogste;
          pixels[y * breedte + x] = tabel ? tabel[Math.min(waarde, tabel.length - 1)] : Math.round((255 * waarde) / hoogste);
        }
      }
    } else if (tabel) {
      for (let i = 0; i < pixels.length; i += 1) pixels[i] = tabel[Math.min(data[i] ?? 0, tabel.length - 1)];
    } else if (kleuren === 1) {
      for (let i = 0; i < pixels.length; i += 1) pixels[i] = data[i] ?? 0;
    } else {
      const grijs = kleuren === 3 ? grijsVanRgb : grijsVanCmyk;
      for (let i = 0; i < pixels.length; i += 1) {
        const k = kleuren * i;
        pixels[i] = grijs(data[k] ?? 0, data[k + 1] ?? 0, data[k + 2] ?? 0, data[k + 3] ?? 0);
      }
    }
    return { ...uit, soort: 'grijs', pixels: afwerken(woordenboek, pixels, vulkleur) };
  } catch {
    return uit;
  }
}

// De vulkleur (grijs, 0 = zwart) na een kleuroperator; bij een kleur die we niet kennen gaan we uit van zwart.
function vulkleurNa(operator, g) {
  const grijs = (w) => Math.max(0, Math.min(255, Math.round(255 * w)));
  if (operator === 'g' && g.length >= 1) return grijs(g.at(-1));
  if (operator === 'rg' && g.length >= 3) return grijs(0.299 * g.at(-3) + 0.587 * g.at(-2) + 0.114 * g.at(-1));
  if (operator === 'k' && g.length >= 4) return grijs((1 - g.at(-1)) * (1 - (0.299 * g.at(-4) + 0.587 * g.at(-3) + 0.114 * g.at(-2))));
  return 0;
}

// De XObjecten van een /Resources-woordenboek: naam naar objectnummer.
function xobjectenIn(bronnen, objecten) {
  const xobjecten = woordenboekBij(bronnen, 'XObject', objecten) ?? '';
  return new Map([...xobjecten.matchAll(/\/([^\s/<>[\]()]+)\s+(\d+)\s+\d+\s+R/g)].map(([, naam, nummer]) => [naam, Number(nummer)]));
}

// Loopt een inhoudsstroom door en zet de getekende beelden in uit; een formulier heeft zijn eigen matrix, bronnen en inhoud.
async function tekenInhoud(pdf, data, bronnen, begin, vul, uit, open) {
  const namen = xobjectenIn(bronnen, pdf.objecten);
  const stapel = [];
  let ctm = begin;
  let vulkleur = vul;
  let operanden = [];
  for (const token of tokens(data)) {
    if (token.soort !== 'operator') { operanden.push(token); continue; }
    const g = operanden.map((o) => o?.waarde);
    if (token.waarde === 'q') stapel.push([ctm, vulkleur]);
    else if (token.waarde === 'Q') [ctm, vulkleur] = stapel.pop() ?? [begin, vul];
    else if (token.waarde === 'cm') { if (g.length >= 6) ctm = vermenigvuldig(g.slice(-6), ctm); }
    else if (['g', 'rg', 'k', 'cs', 'sc', 'scn'].includes(token.waarde)) vulkleur = vulkleurNa(token.waarde, g);
    else if (token.waarde === 'Do') {
      const naam = operanden.at(-1)?.soort === 'naam' ? operanden.at(-1).waarde : null;
      const nummer = naam != null ? namen.get(naam) : undefined;
      const woordenboek = pdf.objecten.get(nummer)?.woordenboek ?? '';
      if (/\/Subtype\s*\/Image/.test(woordenboek)) uit.push(await leesBeeld(pdf, nummer, naam, [...ctm], vulkleur));
      else if (/\/Subtype\s*\/Form/.test(woordenboek) && !open.has(nummer) && open.size < 8) {
        const eigen = getallenReeks(woordenboek, 'Matrix', pdf.objecten);
        const matrix = eigen.length === 6 ? vermenigvuldig(eigen, ctm) : ctm;
        open.add(nummer);
        await tekenInhoud(pdf, await pdf.stroom(nummer), woordenboekBij(woordenboek, 'Resources', pdf.objecten) ?? bronnen,
          matrix, vulkleur, uit, open);
        open.delete(nummer);
      }
    }
    operanden = [];
  }
}

// De beelden van een pagina, in de volgorde waarin de inhoudsstroom ze tekent.
export async function beeldenOpPagina(pdf, pagina) {
  const bronnen = woordenboekBij(pagina.woordenboek, 'Resources', pdf.objecten) ?? '';
  const uit = [];
  await tekenInhoud(pdf, await pdf.inhoud(pagina), bronnen, EENHEID, 0, uit, new Set());
  return uit;
}
