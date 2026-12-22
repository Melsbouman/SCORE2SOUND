// Tekent een bladzijde van een digitale pdf (lijnen, vlakken en letters uit Finale, Sibelius, MuseScore en dergelijke) naar een
// grijs blad, zoals een scan. Ook beelden die tussen de vectoren staan komen erop. Zonder blad telt hij alleen hoeveel er getekend
// zou worden, zodat bladen.mjs kan kiezen tussen tekenen en de scan gebruiken. Niet: patronen en verlopen (die blijven wit),
// doorzichtige groepen, en letters van een lettertype dat niet in de pdf zit.
import { tokens } from '../pdf/tekens.mjs';
import { naarTekst } from '../pdf/lezer.mjs';
import { leesBeeld } from '../pdf/beelden.mjs';
import { leesWaarde, maakDocument } from './pdfwaarden.mjs';
import { leesLetter } from './letters.mjs';
import { heleKader, knip, maakBlad, streekRingen, voegBocht, vul } from './rasteren.mjs';

// De vectoren worden op 300 dpi getekend; een kleine bladzijde groter, een grote niet breder dan de herkenning gebruikt.
const DPI = 300;
const MIN_BREED = 2000;
const MAX_BREED = 2600;
const MAX_PIXELS = 12e6;
// Meer tekenopdrachten dan dit heeft geen bladzijde muziek; zo loopt een kwaadaardig bestand niet door.
const MAX_STAPPEN = 3e6;

const vermenigvuldig = (a, b) => [
  a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5],
];
const klem = (v) => Math.max(0, Math.min(1, Number(v) || 0));
const grijsVanRgb = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const grijsVanCmyk = (c, m, y, k) => (1 - klem(k)) * (1 - grijsVanRgb(klem(c), klem(m), klem(y)));

// Een kleurruimte als functie van de getallen van sc/scn naar grijs (0 tot 1); null is niet schilderen.
function kleurruimte(doc, waarde, bronnen) {
  let ruimte = doc.volg(waarde);
  const eigen = ruimte?.naam ? doc.uit(doc.uit(bronnen, 'ColorSpace'), ruimte.naam) : null;
  if (eigen) ruimte = eigen;
  const soort = ruimte?.naam ?? doc.volg(ruimte?.[0])?.naam;
  if (soort === 'Pattern') return null;
  if (soort === 'Separation' || soort === 'DeviceN') return (g) => 1 - klem(g[0]);
  if (soort === 'Indexed') return () => 0;
  if (soort === 'Lab') return (g) => klem(g[0] / 100);
  return (g) => (g.length >= 4 ? grijsVanCmyk(...g.slice(-4)) : g.length === 3 ? grijsVanRgb(klem(g[0]), klem(g[1]), klem(g[2])) : klem(g[0]));
}

// Ingevoegde beelden (BI ... ID ... EI) kunnen we niet lezen als tekst; die gaan eruit.
const zonderInlineBeelden = (tekst) => tekst.replace(/(^|\s)BI\s*\/[\s\S]*?\sID\s[\s\S]*?EI(?=\s|$)/g, '$1');

// Een pad van [soort, punten] in gebruikersruimte naar rechte stukken, na een matrix.
function vlak(delen, [a, b, c, d, e, f], marge) {
  return delen.map(({ ops, dicht }) => {
    const punten = [];
    let x = 0;
    let y = 0;
    for (const op of ops) {
      const p = [];
      for (let i = 1; i < op.length; i += 2) p.push(a * op[i] + c * op[i + 1] + e, b * op[i] + d * op[i + 1] + f);
      if (op[0] === 2) voegBocht(punten, x, y, p[0], p[1], p[2], p[3], p[4], p[5], marge);
      else punten.push(p[0], p[1]);
      x = p.at(-2);
      y = p.at(-1);
    }
    return { punten, dicht };
  });
}

const padDelen = (pad) => {
  const delen = [];
  for (const op of pad) {
    if (op[0] === 0 || !delen.length) delen.push({ ops: [], dicht: true });
    delen.at(-1).ops.push(op);
  }
  return delen;
};

const vergroting = (m) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
const EENHEID = [1, 0, 0, 1, 0, 0];

// Eén beeld op het blad, door elke pixel terug te rekenen naar het beeld (met een paar monsters per pixel).
function tekenBeeld(blad, kader, m, beeld, masker, doorzichtig, alfa) {
  const [a, b, c, d, e, f] = m;
  const det = a * d - b * c;
  if (!det) return;
  const xs = [e, a + e, c + e, a + c + e];
  const ys = [f, b + f, d + f, b + d + f];
  const x0 = Math.max(kader.x0, Math.floor(Math.min(...xs)));
  const x1 = Math.min(kader.x1, Math.ceil(Math.max(...xs)));
  const y0 = Math.max(kader.y0, Math.floor(Math.min(...ys)));
  const y1 = Math.min(kader.y1, Math.ceil(Math.max(...ys)));
  const n = Math.min(4, Math.max(2, Math.ceil(beeld.breedte / (Math.hypot(a, b) || 1))));
  const monster = (bron, u, v) => bron.pixels[Math.min(bron.hoogte - 1, Math.floor((1 - v) * bron.hoogte)) * bron.breedte + Math.min(bron.breedte - 1, Math.floor(u * bron.breedte))];
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      let som = 0;
      let gewicht = 0;
      for (let sy = 0; sy < n; sy += 1) {
        for (let sx = 0; sx < n; sx += 1) {
          const px = x + (sx + 0.5) / n - e;
          const py = y + (sy + 0.5) / n - f;
          const u = (d * px - c * py) / det;
          const v = (a * py - b * px) / det;
          if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
          const waarde = monster(beeld, u, v);
          const g = doorzichtig && waarde === 255 ? 0 : masker ? monster(masker, u, v) / 255 : 1;
          som += waarde * g;
          gewicht += g;
        }
      }
      if (!gewicht) continue;
      const i = y * blad.breedte + x;
      let dek = (gewicht / (n * n)) * alfa;
      if (kader.masker) dek *= kader.masker[i] / 255;
      blad.pixels[i] = Math.round(blad.pixels[i] + (som / gewicht - blad.pixels[i]) * dek);
    }
  }
}

function maakTekenaar(pdf, doc, blad, ontcijfer) {
  const letters = new Map();
  const teller = { getekend: 0, stappen: 0 };

  const letter = async (verwijzing) => {
    const sleutel = verwijzing?.ref ?? verwijzing;
    if (!letters.has(sleutel)) {
      let gelezen = null;
      try { gelezen = await leesLetter(doc, doc.volg(verwijzing)); } catch { /* dan overslaan */ }
      letters.set(sleutel, gelezen);
    }
    return letters.get(sleutel);
  };

  const schilder = (ringen, grijs, staat, alfa, evenOneven = false) => {
    if (grijs == null || alfa <= 0) return;
    teller.getekend += 1;
    if (blad) vul(blad, ringen, { grijs: Math.round(255 * grijs), alfa, evenOneven, kader: staat.kader });
  };

  const streek = (delen, staat) => {
    if (!blad) { schilder([], staat.streep.grijs, staat, staat.alfaStreek); return; }
    const s = vergroting(staat.ctm);
    const ringen = streekRingen(vlak(delen, EENHEID, 0.1 / s), {
      dikte: Math.max(staat.dikte, 1 / s),
      uiteinde: staat.uiteinde,
      hoek: staat.hoek,
      verstek: staat.verstek,
      streep: staat.streepjes,
      fase: staat.fase,
      marge: 0.1 / s,
    });
    const [a, b, c, d, e, f] = staat.ctm;
    schilder(ringen.map((ring) => {
      const uit = new Array(ring.length);
      for (let i = 0; i < ring.length; i += 2) {
        uit[i] = a * ring[i] + c * ring[i + 1] + e;
        uit[i + 1] = b * ring[i] + d * ring[i + 1] + f;
      }
      return uit;
    }), staat.streep.grijs, staat, staat.alfaStreek);
  };

  async function loop(data, bronnen, staat, open) {
    const stapel = [];
    const basis = staat.ctm;
    let tm = EENHEID;
    let tlm = EENHEID;
    let delen = [];
    let nu = [0, 0];
    let start = [0, 0];
    let knipRegel = null;
    let operanden = [];
    const reeksen = [];

    const verschuif = (tx, ty) => { tlm = vermenigvuldig([1, 0, 0, 1, tx, ty], tlm); tm = tlm; };
    const begin = (x, y) => { delen.push({ ops: [[0, x, y]], dicht: false }); nu = [x, y]; start = [x, y]; };
    const voeg = (op) => {
      if (!delen.length || delen.at(-1).dicht) begin(...nu);
      delen.at(-1).ops.push(op);
      nu = op.slice(-2);
    };
    const sluit = () => {
      const deel = delen.at(-1);
      if (deel && !deel.dicht) { deel.dicht = true; nu = [...start]; }
    };
    const klaar = (vullen, strepen, evenOneven) => {
      if (vullen && delen.length) {
        schilder(blad ? vlak(delen, staat.ctm, 0.1).map((d) => d.punten) : [], staat.vul.grijs, staat, staat.alfaVul, evenOneven);
      }
      if (strepen && delen.length) streek(delen, staat);
      if (knipRegel != null && blad) staat.kader = knip(blad, staat.kader, vlak(delen, staat.ctm, 0.1).map((d) => d.punten), knipRegel);
      knipRegel = null;
      delen = [];
    };

    const toon = async (bytes) => {
      const info = staat.font;
      if (!info) return;
      const stap = info.tweeBytes ? 2 : 1;
      for (let i = 0; i + stap - 1 < bytes.length; i += stap) {
        const code = stap === 2 ? bytes[i] * 256 + bytes[i + 1] : bytes[i];
        const trm = vermenigvuldig([staat.grootte * staat.schaal, 0, 0, staat.grootte, 0, staat.stijging], vermenigvuldig(tm, staat.ctm));
        const zichtbaar = staat.weergave !== 3 && staat.weergave !== 7;
        const vullen = [0, 2, 4, 6].includes(staat.weergave);
        if (zichtbaar && info.type3) {
          const proc = info.type3.teken(code);
          if (proc && open.size < 4) {
            open.add(proc);
            const kind = { ...staat, ctm: vermenigvuldig(info.type3.matrix, trm), font: null, streep: staat.vul };
            await loop(await doc.stroom(proc), info.type3.bronnen ?? bronnen, kind, open);
            open.delete(proc);
          }
        } else if (zichtbaar && info.pad) {
          const pad = info.pad(code);
          if (pad.length) {
            const ringen = blad ? vlak(padDelen(pad), trm, 0.1).map((d) => d.punten) : [];
            if (vullen) schilder(ringen, staat.vul.grijs, staat, staat.alfaVul);
            if (staat.weergave === 1 || staat.weergave === 2 || staat.weergave === 5 || staat.weergave === 6) {
              const lijnen = streekRingen(ringen.map((punten) => ({ punten, dicht: true })), { dikte: Math.max(1, staat.dikte * vergroting(staat.ctm)), hoek: 1 });
              schilder(lijnen, staat.streep.grijs, staat, staat.alfaStreek);
            }
          }
        }
        const tx = (info.breedte(code) * staat.grootte + staat.tekenruimte + (stap === 1 && code === 32 ? staat.woordruimte : 0)) * staat.schaal;
        tm = vermenigvuldig([1, 0, 0, 1, tx, 0], tm);
      }
    };

    const doe = async (naam) => {
      const verwijzing = doc.uit(bronnen, 'XObject')?.[naam];
      const boek = doc.volg(verwijzing);
      if (!boek) return;
      const soort = doc.naam(boek, 'Subtype');
      if (soort === 'Image') {
        if (!blad) return;
        const beeld = await leesPlaatje(verwijzing.ref, staat);
        if (!beeld) return;
        const masker = boek.SMask?.ref != null ? await leesPlaatje(boek.SMask.ref, staat) : null;
        teller.getekend += 1;
        tekenBeeld(blad, staat.kader, staat.ctm, beeld, masker, doc.uit(boek, 'ImageMask') === true, staat.alfaVul);
      } else if (soort === 'Form' && !open.has(verwijzing.ref) && open.size < 8) {
        const matrix = (doc.uit(boek, 'Matrix') ?? EENHEID).map(doc.volg);
        const kind = { ...staat, ctm: vermenigvuldig(matrix, staat.ctm) };
        const vak = doc.uit(boek, 'BBox')?.map(doc.volg);
        if (vak && blad) {
          const [x0, y0, x1, y1] = vak;
          kind.kader = knip(blad, staat.kader, vlak([{ ops: [[0, x0, y0], [1, x1, y0], [1, x1, y1], [1, x0, y1]], dicht: true }], kind.ctm, 0.1).map((d) => d.punten));
        }
        open.add(verwijzing.ref);
        await loop(await doc.stroom(verwijzing), doc.uit(boek, 'Resources') ?? bronnen, kind, open);
        open.delete(verwijzing.ref);
      }
    };

    const leesPlaatje = async (nummer, st) => {
      try {
        const beeld = await leesBeeld(pdf, nummer, '', st.ctm, Math.round(255 * (st.vul.grijs ?? 0)));
        if (beeld.soort === 'grijs') return beeld;
        if (beeld.soort === 'jpeg' && ontcijfer) return await ontcijfer(beeld.bytes, 'image/jpeg', { foto: false });
      } catch { /* een beeld dat niet te lezen is slaan we over */ }
      return null;
    };

    for (const token of tokens(zonderInlineBeelden(typeof data === 'string' ? data : naarTekst(data)))) {
      if (token.soort === 'teken') {
        if (token.waarde === '[') reeksen.push(operanden.length);
        else if (token.waarde === ']' && reeksen.length) operanden.push(operanden.splice(reeksen.pop()));
        continue;
      }
      if (token.soort !== 'operator') { operanden.push(token); continue; }
      teller.stappen += 1;
      if (teller.stappen > MAX_STAPPEN) return;
      const g = operanden.map((o) => o?.waarde);
      const getal = (k) => Number(g.at(-k)) || 0;
      const zes = () => g.slice(-6).map(Number);
      const naamOp = (k) => (operanden.at(-k)?.soort === 'naam' ? operanden.at(-k).waarde : null);
      const laatste = operanden.at(-1);
      const zetKleur = (sleutel, grijs, ruimte) => { staat[sleutel] = { grijs, ruimte }; };
      switch (token.waarde) {
        case 'q': stapel.push({ ...staat }); break;
        case 'Q': if (stapel.length) Object.assign(staat, stapel.pop()); break;
        case 'cm': if (g.length >= 6) staat.ctm = vermenigvuldig(zes(), staat.ctm); break;
        case 'm': begin(getal(2), getal(1)); break;
        case 'l': voeg([1, getal(2), getal(1)]); break;
        case 'c': if (g.length >= 6) voeg([2, ...zes()]); break;
        case 'v': voeg([2, ...nu, getal(4), getal(3), getal(2), getal(1)]); break;
        case 'y': voeg([2, getal(4), getal(3), getal(2), getal(1), getal(2), getal(1)]); break;
        case 'h': sluit(); break;
        case 're': {
          const [x, y, w, h] = [getal(4), getal(3), getal(2), getal(1)];
          begin(x, y);
          voeg([1, x + w, y]); voeg([1, x + w, y + h]); voeg([1, x, y + h]);
          sluit();
          break;
        }
        case 'S': klaar(false, true); break;
        case 's': sluit(); klaar(false, true); break;
        case 'f': case 'F': klaar(true, false, false); break;
        case 'f*': klaar(true, false, true); break;
        case 'B': klaar(true, true, false); break;
        case 'B*': klaar(true, true, true); break;
        case 'b': sluit(); klaar(true, true, false); break;
        case 'b*': sluit(); klaar(true, true, true); break;
        case 'n': klaar(false, false); break;
        case 'W': knipRegel = false; break;
        case 'W*': knipRegel = true; break;
        case 'w': staat.dikte = getal(1); break;
        case 'J': staat.uiteinde = getal(1); break;
        case 'j': staat.hoek = getal(1); break;
        case 'M': staat.verstek = getal(1); break;
        case 'd': staat.streepjes = Array.isArray(operanden.at(-2)) ? operanden.at(-2).map((o) => Number(o.waarde) || 0) : []; staat.fase = getal(1); break;
        case 'g': zetKleur('vul', klem(getal(1)), null); break;
        case 'G': zetKleur('streep', klem(getal(1)), null); break;
        case 'rg': zetKleur('vul', grijsVanRgb(getal(3), getal(2), getal(1)), null); break;
        case 'RG': zetKleur('streep', grijsVanRgb(getal(3), getal(2), getal(1)), null); break;
        case 'k': zetKleur('vul', grijsVanCmyk(getal(4), getal(3), getal(2), getal(1)), null); break;
        case 'K': zetKleur('streep', grijsVanCmyk(getal(4), getal(3), getal(2), getal(1)), null); break;
        case 'cs': case 'CS': {
          const ruimte = kleurruimte(doc, { naam: naamOp(1) }, bronnen);
          zetKleur(token.waarde === 'cs' ? 'vul' : 'streep', ruimte ? 0 : null, ruimte);
          break;
        }
        case 'sc': case 'scn': case 'SC': case 'SCN': {
          const sleutel = token.waarde[0] === 's' ? 'vul' : 'streep';
          const { ruimte, grijs } = staat[sleutel];
          const getallen = operanden.filter((o) => o?.soort === 'getal').map((o) => o.waarde);
          if (getallen.length && !(grijs == null && ruimte == null)) {
            zetKleur(sleutel, ruimte ? ruimte(getallen) : kleurruimte(doc, null, bronnen)(getallen), ruimte);
          }
          break;
        }
        case 'gs': {
          const extra = doc.uit(doc.uit(bronnen, 'ExtGState'), naamOp(1));
          if (!extra) break;
          const w = (sleutel) => doc.uit(extra, sleutel);
          if (w('ca') != null) staat.alfaVul = klem(w('ca'));
          if (w('CA') != null) staat.alfaStreek = klem(w('CA'));
          if (w('LW') != null) staat.dikte = w('LW');
          if (w('LC') != null) staat.uiteinde = w('LC');
          if (w('LJ') != null) staat.hoek = w('LJ');
          break;
        }
        case 'BT': tm = EENHEID; tlm = EENHEID; break;
        case 'Tf': {
          const verwijzing = doc.uit(bronnen, 'Font')?.[naamOp(2)];
          staat.font = verwijzing ? await letter(verwijzing) : null;
          staat.grootte = getal(1);
          break;
        }
        case 'TL': staat.regel = getal(1); break;
        case 'Tc': staat.tekenruimte = getal(1); break;
        case 'Tw': staat.woordruimte = getal(1); break;
        case 'Tz': staat.schaal = getal(1) / 100 || 1; break;
        case 'Ts': staat.stijging = getal(1); break;
        case 'Tr': staat.weergave = getal(1); break;
        case 'Td': verschuif(getal(2), getal(1)); break;
        case 'TD': staat.regel = -getal(1); verschuif(getal(2), getal(1)); break;
        case 'Tm': if (g.length >= 6) { tlm = zes(); tm = tlm; } break;
        case 'T*': verschuif(0, -staat.regel); break;
        case 'Tj': if (laatste?.soort === 'tekst') await toon(laatste.bytes); break;
        case "'": verschuif(0, -staat.regel); if (laatste?.soort === 'tekst') await toon(laatste.bytes); break;
        case '"':
          staat.woordruimte = getal(3);
          staat.tekenruimte = getal(2);
          verschuif(0, -staat.regel);
          if (laatste?.soort === 'tekst') await toon(laatste.bytes);
          break;
        case 'TJ':
          for (const deel of Array.isArray(laatste) ? laatste : []) {
            if (deel.soort === 'tekst') await toon(deel.bytes);
            else if (deel.soort === 'getal') tm = vermenigvuldig([1, 0, 0, 1, (-deel.waarde / 1000) * staat.grootte * staat.schaal, 0], tm);
          }
          break;
        case 'Do': if (naamOp(1) != null) await doe(leesWaarde(`/${naamOp(1)}`)?.naam); break;
        default: break;
      }
      operanden = [];
    }
    staat.ctm = basis;
  }

  return { loop, teller };
}

// Een waarde die een pagina ook van zijn ouders kan erven (/Resources, /CropBox).
function geerfd(doc, pagina, sleutel) {
  let boek = doc.object(pagina.nummer);
  for (let i = 0; i < 20 && boek; i += 1, boek = doc.uit(boek, 'Parent')) {
    const waarde = doc.uit(boek, sleutel);
    if (waarde != null) return waarde;
  }
  return null;
}

// Alle inhoudsstromen van de pagina achter elkaar.
async function inhoudVan(doc, pagina) {
  const waarde = doc.object(pagina.nummer)?.Contents;
  const lijst = doc.volg(waarde);
  const delen = [];
  for (const deel of Array.isArray(lijst) ? lijst : [waarde]) {
    if (deel?.ref != null) delen.push(naarTekst(await doc.stroom(deel)));
  }
  return delen.join('\n');
}

async function uitvoeren(pdf, pagina, blad, ctm, ontcijfer) {
  const doc = maakDocument(pdf);
  const bronnen = geerfd(doc, pagina, 'Resources');
  const staat = {
    ctm,
    vul: { grijs: 0, ruimte: null },
    streep: { grijs: 0, ruimte: null },
    alfaVul: 1,
    alfaStreek: 1,
    dikte: 1,
    uiteinde: 0,
    hoek: 0,
    verstek: 10,
    streepjes: [],
    fase: 0,
    kader: blad ? heleKader(blad) : null,
    font: null,
    grootte: 0,
    regel: 0,
    tekenruimte: 0,
    woordruimte: 0,
    schaal: 1,
    stijging: 0,
    weergave: 0,
  };
  const tekenaar = maakTekenaar(pdf, doc, blad, ontcijfer);
  await tekenaar.loop(await inhoudVan(doc, pagina), bronnen, staat, new Set());
  return { doc, getekend: tekenaar.teller.getekend };
}

// De zichtbare rechthoek van een bladzijde: de CropBox binnen de MediaBox.
function zichtbaar(doc, pagina) {
  const [a, b, c, d] = pagina.maat;
  const maat = [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
  const vak = geerfd(doc, pagina, 'CropBox')?.map(doc.volg);
  if (!vak) return maat;
  const uit = [Math.max(maat[0], Math.min(vak[0], vak[2])), Math.max(maat[1], Math.min(vak[1], vak[3])), Math.min(maat[2], Math.max(vak[0], vak[2])), Math.min(maat[3], Math.max(vak[1], vak[3]))];
  return uit[2] > uit[0] && uit[3] > uit[1] ? uit : maat;
}

// Hoeveel vlakken, lijnen en letters er op de bladzijde staan (zonder ze te tekenen; onzichtbare OCR-tekst telt niet).
export async function telTekenwerk(pdf, pagina) {
  return (await uitvoeren(pdf, pagina, null, EENHEID, null)).getekend;
}

// De bladzijde als grijs blad { breedte, hoogte, pixels } (nog zonder de /Rotate van de bladzijde).
export async function tekenPagina(pdf, pagina, { ontcijfer = null } = {}) {
  const [x0, y0, x1, y1] = zichtbaar(maakDocument(pdf), pagina);
  const w = x1 - x0 || 612;
  const h = y1 - y0 || 792;
  const schaal = Math.min(Math.max(DPI / 72, MIN_BREED / w), MAX_BREED / w, Math.sqrt(MAX_PIXELS / (w * h)));
  const blad = maakBlad(Math.max(1, Math.round(w * schaal)), Math.max(1, Math.round(h * schaal)));
  await uitvoeren(pdf, pagina, blad, [schaal, 0, 0, -schaal, -x0 * schaal, y1 * schaal], ontcijfer);
  return blad;
}
