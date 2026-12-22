// De waarden in een pdf als gewone JavaScript-waarden, met verwijzingen die je kunt volgen, en de inhoud van een stroom met alle
// gangbare filters. Bouwt op pdf/lezer.mjs (die de objecten zoekt). Een woordenboek is een object (sleutels zonder /), een naam
// is { naam }, een tekst is { bytes }, een verwijzing { ref }, een reeks een Array.
import { tokens } from '../pdf/tekens.mjs';
import { naarTekst } from '../pdf/lezer.mjs';
import { ongedaanVoorspeller } from '../pdf/beelden.mjs';

const naamTekst = (naam) => (naam.includes('#') ? naam.replace(/#([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(Number.parseInt(h, 16))) : naam);

// De eerste waarde in een stuk tekst (meestal het woordenboek van een object).
// Flate uitpakken en houden wat er al uit is als de stroom daarna fout gaat: sommige programma's tellen het regeleinde mee in
// /Length, en DecompressionStream struikelt daarover (inflate uit de lezer geeft dan niets).
async function pakUit(ruw) {
  const stroom = new DecompressionStream('deflate');
  const schrijver = stroom.writable.getWriter();
  schrijver.write(ruw).catch(() => {});
  schrijver.close().catch(() => {});
  const lezer = stroom.readable.getReader();
  const delen = [];
  try {
    for (;;) {
      const { value, done } = await lezer.read();
      if (done) break;
      delen.push(value);
    }
  } catch { /* wat er al was is goed */ }
  return new Uint8Array(await new Blob(delen).arrayBuffer());
}

export function leesWaarde(tekst) {
  const stapel = [{ soort: 'reeks', items: [] }];
  for (const token of tokens(tekst)) {
    const boven = stapel.at(-1);
    let waarde;
    if (token.soort === 'getal') waarde = token.waarde;
    else if (token.soort === 'naam') waarde = { naam: naamTekst(token.waarde) };
    else if (token.soort === 'tekst') waarde = { bytes: token.bytes };
    else if (token.soort === 'teken' && (token.waarde === '<<' || token.waarde === '[')) {
      if (stapel.length > 40) break;
      stapel.push({ soort: token.waarde === '<<' ? 'boek' : 'reeks', items: [] });
      continue;
    } else if (token.soort === 'teken') {
      if (stapel.length === 1) break;
      const klaar = stapel.pop();
      if (klaar.soort === 'reeks') waarde = klaar.items;
      else {
        waarde = Object.create(null);
        for (let i = 0; i + 1 < klaar.items.length; i += 2) if (klaar.items[i]?.naam != null) waarde[klaar.items[i].naam] = klaar.items[i + 1];
      }
    } else if (token.waarde === 'R' && boven.items.length >= 2) {
      boven.items.pop();
      waarde = { ref: boven.items.pop() };
      boven.items.push(waarde);
      continue;
    } else waarde = token.waarde === 'true' ? true : token.waarde === 'false' ? false : null;
    stapel.at(-1).items.push(waarde);
    // Na de eerste complete waarde op het hoogste niveau zijn we klaar (bij een getal kan er nog "0 R" volgen).
    if (stapel.length === 1 && typeof waarde === 'object' && waarde !== null && !waarde.ref) break;
  }
  return stapel[0].items[0] ?? null;
}

function ascii85(data) {
  const uit = [];
  let groep = [];
  const schrijf = (aantal) => {
    let waarde = 0;
    for (let i = 0; i < 5; i += 1) waarde = waarde * 85 + (groep[i] ?? 84);
    for (let i = 0; i < aantal; i += 1) uit.push(Math.floor(waarde / 2 ** (24 - 8 * i)) & 255);
    groep = [];
  };
  for (const byte of data) {
    if (byte === 126) break;
    if (byte === 122 && !groep.length) { uit.push(0, 0, 0, 0); continue; }
    if (byte < 33 || byte > 117) continue;
    groep.push(byte - 33);
    if (groep.length === 5) schrijf(4);
  }
  if (groep.length > 1) schrijf(groep.length - 1);
  return Uint8Array.from(uit);
}

function asciiHex(data) {
  const hex = naarTekst(data).split('>')[0].replace(/[^0-9A-Fa-f]/g, '');
  const vol = hex.length % 2 ? `${hex}0` : hex;
  return Uint8Array.from({ length: vol.length / 2 }, (_, i) => Number.parseInt(vol.slice(2 * i, 2 * i + 2), 16));
}

function lzw(data, vroeg = 1) {
  const uit = [];
  let tabel = [];
  const begin = () => {
    tabel = [];
    for (let i = 0; i < 256; i += 1) tabel.push([i]);
    tabel.push(null, null);
  };
  begin();
  let bits = 9;
  let buffer = 0;
  let aantal = 0;
  let vorige = null;
  for (const byte of data) {
    buffer = ((buffer << 8) | byte) & 0xffffff;
    aantal += 8;
    while (aantal >= bits) {
      const code = (buffer >> (aantal - bits)) & ((1 << bits) - 1);
      aantal -= bits;
      if (code === 256) { begin(); bits = 9; vorige = null; continue; }
      if (code === 257) return Uint8Array.from(uit);
      const reeks = tabel[code] ?? (vorige ? [...vorige, vorige[0]] : null);
      if (!reeks) return Uint8Array.from(uit);
      for (const b of reeks) uit.push(b);
      if (vorige && tabel.length < 4096) tabel.push([...vorige, reeks[0]]);
      vorige = reeks;
      if (tabel.length + vroeg >= 1 << bits && bits < 12) bits += 1;
    }
  }
  return Uint8Array.from(uit);
}

function runLength(data) {
  const uit = [];
  for (let i = 0; i < data.length;) {
    const n = data[i];
    if (n === 128) break;
    if (n < 128) { for (let k = 1; k <= n + 1; k += 1) uit.push(data[i + k] ?? 0); i += n + 2; } else { for (let k = 0; k < 257 - n; k += 1) uit.push(data[i + 1] ?? 0); i += 2; }
  }
  return Uint8Array.from(uit);
}

// Toegang tot de waarden van een geopende pdf.
export function maakDocument(pdf) {
  const gelezen = new Map();
  const uitgepakt = new Map();
  const object = (nummer) => {
    if (!gelezen.has(nummer)) {
      const tekst = pdf.objecten.get(nummer)?.woordenboek;
      gelezen.set(nummer, tekst != null ? leesWaarde(tekst) : null);
    }
    return gelezen.get(nummer);
  };
  const volg = (waarde) => {
    let uit = waarde;
    for (let i = 0; i < 8 && uit?.ref != null; i += 1) uit = object(uit.ref);
    return uit ?? null;
  };
  // Het item van een woordenboek, met de verwijzing gevolgd.
  const uit = (boek, sleutel) => volg(volg(boek)?.[sleutel]);
  const naam = (boek, sleutel) => uit(boek, sleutel)?.naam ?? null;

  // De inhoud van een stroomobject (verwijzing { ref }), met de filters ongedaan gemaakt; beeldfilters blijven zoals ze zijn.
  const stroom = async (verwijzing) => {
    const nummer = verwijzing?.ref;
    if (nummer == null) return new Uint8Array(0);
    if (uitgepakt.has(nummer)) return uitgepakt.get(nummer);
    const boek = object(nummer);
    let data = pdf.objecten.get(nummer)?.ruw ?? new Uint8Array(0);
    const rij = (w) => (Array.isArray(w) ? w.map(volg) : w == null ? [] : [w]);
    const filters = rij(uit(boek, 'Filter'));
    const parameters = rij(uit(boek, 'DecodeParms'));
    for (const [i, filter] of filters.entries()) {
      const parms = parameters[i] ?? null;
      if (filter?.naam === 'FlateDecode' || filter?.naam === 'Fl') data = await pakUit(data);
      else if (filter?.naam === 'ASCII85Decode') data = ascii85(data);
      else if (filter?.naam === 'ASCIIHexDecode') data = asciiHex(data);
      else if (filter?.naam === 'LZWDecode') data = lzw(data, uit(parms, 'EarlyChange') ?? 1);
      else if (filter?.naam === 'RunLengthDecode') data = runLength(data);
      else break;
      if ((uit(parms, 'Predictor') ?? 1) >= 10) {
        data = ongedaanVoorspeller(data, uit(parms, 'Colors') ?? 1, uit(parms, 'BitsPerComponent') ?? 8, uit(parms, 'Columns') ?? 1);
      }
    }
    uitgepakt.set(nummer, data);
    return data;
  };
  return { pdf, object, volg, uit, naam, stroom };
}
