// Een lettertype van een pdf-bladzijde: welke codes staan er in een tekst, hoe breed is elk teken en welke vorm heeft het. De vorm
// is een pad (zie truetype.mjs) in tekstruimte: 1 is de lettergrootte. Een lettertype dat niet in de pdf zit of dat we niet
// kunnen lezen heeft geen vormen (de letter wordt overgeslagen), maar wel zijn breedtes.
import { leesTrueType, tabellen } from './truetype.mjs';
import { leesCff } from './cff.mjs';
import { leesType1 } from './type1.mjs';
import { NAAM_BIJ_UNICODE, STANDAARD } from './tekencodes.mjs';

const UNICODE_BIJ_NAAM = new Map([...NAAM_BIJ_UNICODE].map(([code, naam]) => [naam, code]));
const unicodeVanNaam = (naam) => UNICODE_BIJ_NAAM.get(naam)
  ?? (/^uni[0-9A-F]{4}$/.test(naam) ? Number.parseInt(naam.slice(3), 16) : naam.length === 1 ? naam.charCodeAt(0) : null);

const zet = (pad, [a, b, c, d, e, f]) => pad.map((op) => {
  const uit = [op[0]];
  for (let i = 1; i < op.length; i += 2) uit.push(a * op[i] + c * op[i + 1] + e, b * op[i] + d * op[i + 1] + f);
  return uit;
});

// De naam bij elke code volgens de /Encoding van het lettertype; null als er niets over die code staat.
function codering(doc, font) {
  const enc = doc.uit(font, 'Encoding');
  const basis = enc?.naam ?? doc.naam(enc, 'BaseEncoding');
  const eigen = new Map();
  let code = 0;
  for (const deel of doc.uit(enc, 'Differences') ?? []) {
    if (typeof deel === 'number') code = deel;
    else if (deel?.naam != null) { eigen.set(code, deel.naam); code += 1; }
  }
  let tekens = null;
  if (basis === 'WinAnsiEncoding') tekens = new TextDecoder('windows-1252');
  else if (basis === 'MacRomanEncoding') tekens = new TextDecoder('macintosh');
  const vanBasis = (c) => {
    if (tekens) return NAAM_BIJ_UNICODE.get(tekens.decode(Uint8Array.of(c)).codePointAt(0)) ?? null;
    return basis === 'StandardEncoding' ? STANDAARD.get(c) ?? null : null;
  };
  return { heeft: Boolean(basis) || eigen.size > 0, verschil: (c) => eigen.get(c) ?? null, naam: (c) => eigen.get(c) ?? vanBasis(c) };
}

// Code naar glyf in een TrueType-lettertype zonder CID, op de manieren die pdf-lezers gebruiken.
function trueTypeGid(tt, enc, symbool) {
  const uni = tt.cmaps.get('3,1') ?? tt.cmaps.get('0,3') ?? tt.cmaps.get('0,0') ?? tt.cmaps.get('3,10');
  const sym = tt.cmaps.get('3,0');
  const mac = tt.cmaps.get('1,0');
  const symbolisch = (code) => (sym ? sym(code) || sym(0xf000 + code) : 0) || (mac ? mac(code) : 0);
  const opNaam = (code) => {
    const naam = enc.naam(code) ?? (symbool ? null : STANDAARD.get(code));
    if (!naam) return 0;
    const u = unicodeVanNaam(naam);
    if (uni && u != null && uni(u)) return uni(u);
    if (mac && u != null) {
      const macCode = new TextDecoder('macintosh').decode(Uint8Array.from({ length: 256 }, (_, i) => i)).indexOf(String.fromCodePoint(u));
      if (macCode >= 0 && mac(macCode)) return mac(macCode);
    }
    const g = /^(?:g|G|glyph|index)(\d+)$/.exec(naam);
    return tt.gidVanNaam(naam) || (g ? Number(g[1]) : 0);
  };
  return (code) => (symbool || !enc.heeft ? symbolisch(code) || opNaam(code) : opNaam(code) || symbolisch(code))
    || (uni ? uni(code) || uni(0xf000 + code) : 0)
    || (code < tt.aantal && !tt.cmaps.size ? code : 0);
}

// Het ingebedde lettertypebestand als { pad(code of cid) }, of null.
async function leesBestand(doc, omschrijving, font, { cidNaarGid = null, cid = false }) {
  const boek = doc.volg(omschrijving);
  const verwijzing = boek?.FontFile2 ?? boek?.FontFile3 ?? boek?.FontFile;
  if (!verwijzing) return null;
  const data = await doc.stroom(verwijzing);
  if (data.length < 8) return null;
  const symbool = Boolean((doc.uit(boek, 'Flags') ?? 0) & 4);
  const kop = String.fromCharCode(...data.subarray(0, 4));
  const trueType = kop === '\x00\x01\x00\x00' || kop === 'true' || kop === 'ttcf';

  if (trueType) {
    const tt = leesTrueType(data);
    const schaal = [1 / tt.eenheden, 0, 0, 1 / tt.eenheden, 0, 0];
    const gid = cid ? (c) => (cidNaarGid ? cidNaarGid(c) : c) : trueTypeGid(tt, codering(doc, font), symbool);
    return (code) => zet(tt.pad(gid(code)), schaal);
  }

  if (kop === 'OTTO' || data[0] === 1) {
    const tabel = kop === 'OTTO' ? tabellen(data) : null;
    const cff = leesCff(tabel ? tabel.get('CFF ') : data);
    let gid;
    if (cid) gid = (c) => (cff.isCid ? cff.gidVanCid(c) : cidNaarGid ? cidNaarGid(c) : c);
    else {
      const enc = codering(doc, font);
      // Bij OpenType zonder bruikbare namen wijst de cmap de weg.
      const viaCmap = tabel?.get('cmap') ? trueTypeGid(leesTrueType(data), enc, symbool) : null;
      gid = (code) => {
        const naam = enc.naam(code);
        return (naam ? cff.gidVanNaam(naam) : 0) || (viaCmap ? viaCmap(code) : 0) || cff.gidVanCode(code);
      };
    }
    return (code) => {
      const g = gid(code);
      return zet(cff.pad(g), cff.matrix(g));
    };
  }

  const t1 = leesType1(data);
  const enc = codering(doc, font);
  return (code) => {
    const naam = enc.verschil(code) ?? (enc.heeft ? enc.naam(code) : null) ?? t1.naamVanCode(code);
    return naam && t1.heeft(naam) ? zet(t1.pad(naam), t1.matrix) : [];
  };
}

const bewaard = (maak) => {
  const gelezen = new Map();
  return (code) => {
    if (!gelezen.has(code)) {
      let pad = [];
      try { pad = maak(code); } catch { /* een kapot teken slaan we over */ }
      gelezen.set(code, pad);
    }
    return gelezen.get(code);
  };
};

// { tweeBytes, breedte(code) (in tekstruimte), pad(code) of null, type3 of null }
export async function leesLetter(doc, font) {
  const soort = doc.naam(font, 'Subtype');
  if (soort === 'Type0') {
    const kind = doc.volg(doc.uit(font, 'DescendantFonts')?.[0]);
    const standaard = doc.uit(kind, 'DW') ?? 1000;
    const breedtes = new Map();
    const w = doc.uit(kind, 'W') ?? [];
    for (let i = 0; i + 1 < w.length;) {
      const eerste = doc.volg(w[i]);
      const tweede = doc.volg(w[i + 1]);
      if (Array.isArray(tweede)) { tweede.forEach((b, k) => breedtes.set(eerste + k, doc.volg(b))); i += 2; } else {
        for (let c = eerste; c <= tweede && c - eerste < 70000; c += 1) breedtes.set(c, doc.volg(w[i + 2]));
        i += 3;
      }
    }
    let cidNaarGid = null;
    if (kind?.CIDToGIDMap?.ref != null && !doc.uit(kind, 'CIDToGIDMap')?.naam) {
      const tabel = await doc.stroom(kind.CIDToGIDMap);
      cidNaarGid = (cid) => ((tabel[2 * cid] << 8) | tabel[2 * cid + 1]) || 0;
    }
    let maak = null;
    try { maak = await leesBestand(doc, kind?.FontDescriptor, kind, { cid: true, cidNaarGid }); } catch { /* dan zonder vormen */ }
    return { tweeBytes: true, breedte: (cid) => (breedtes.get(cid) ?? standaard) / 1000, pad: maak && bewaard(maak), type3: null };
  }

  const eerste = doc.uit(font, 'FirstChar') ?? 0;
  const reeks = (doc.uit(font, 'Widths') ?? []).map(doc.volg);
  const omschrijving = doc.uit(font, 'FontDescriptor');
  const ontbrekend = doc.uit(omschrijving, 'MissingWidth');
  const type3 = soort === 'Type3' ? {
    matrix: (doc.uit(font, 'FontMatrix') ?? [0.001, 0, 0, 0.001, 0, 0]).map(doc.volg),
    bronnen: doc.uit(font, 'Resources'),
  } : null;
  const schaal = type3 ? type3.matrix[0] : 0.001;
  const breedte = (code) => {
    const b = reeks[code - eerste];
    return b != null ? b * schaal : ontbrekend != null ? ontbrekend / 1000 : 0.5;
  };
  if (type3) {
    const enc = codering(doc, font);
    const procs = doc.uit(font, 'CharProcs');
    type3.teken = (code) => procs?.[enc.naam(code)] ?? null;
    return { tweeBytes: false, breedte, pad: null, type3 };
  }
  let maak = null;
  try { maak = await leesBestand(doc, omschrijving, font, {}); } catch { /* dan zonder vormen */ }
  return { tweeBytes: false, breedte, pad: maak && bewaard(maak), type3: null };
}
