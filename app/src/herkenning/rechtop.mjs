// Een scan rechtop zetten, vóór de eigen herkenning. Staan er op het blad geen lange notenbalken, dan wordt het blad 90 en 270
// graden gedraaid en gaat de draaiing met de meeste notenbalken door. Daarna wordt een blad dat op zijn kop staat 180 graden
// gedraaid (zie opZijnKop). Is het blad meer dan 1,2 keer zo breed als hoog en zit er midden een witte strook zonder notenlijnen met aan
// beide kanten notenbalken (twee bladzijden naast elkaar, zoals Masque), dan wordt het daar geknipt, links eerst. Vindt geen
// draaiing notenbalken, dan komt het blad ongewijzigd terug. Staan er op een liggend blad vier bladzijden (2 bij 2, zie
// vier.mjs), dan komen die vier terug in leesvolgorde. Elk teruggegeven blad ({ breedte, hoogte, pixels }, 0 = zwart)
// krijgt herkomst: { draai, helft }.
import { zwartWit, papierDrempel } from './beeld.mjs';
import { meetSchaal } from './schaal.mjs';
import { vindBalken } from './raster.mjs';
import { draai } from './bladen.mjs';
import { kolomGrens, rijGrens } from './vier.mjs';

// De notenbalken op een grijs blad (ook met een drempel net onder het papier, voor lichtgrijze lijnen), met het zwartwitbeeld
// en de schaal waarmee ze gevonden zijn.
function balkenVan(grijs) {
  try {
    let zw = zwartWit(grijs);
    let schaal = meetSchaal(zw);
    let raster = vindBalken(zw, schaal);
    if (!raster.balken.length) {
      zw = zwartWit(grijs, { drempel: papierDrempel(grijs.pixels) });
      schaal = meetSchaal(zw);
      raster = vindBalken(zw, schaal);
    }
    return { balken: raster.balken, zw, schaal };
  } catch {
    return { balken: [] };
  }
}
// De totale lengte van de notenbalken: een echte balk loopt over het blad, losse treffers in een gedraaid blad zijn kort.
const lengteVan = (balken) => balken.reduce((som, balk) => som + Math.max(0, balk.rechts - balk.links), 0);

// Een stuk van een blad: kolommen van x0 tot x1, rijen van y0 tot y1.
function uitsnede(grijs, x0, x1, y0 = 0, y1 = grijs.hoogte) {
  const breedte = x1 - x0;
  const hoogte = y1 - y0;
  const pixels = new Uint8Array(breedte * hoogte);
  for (let y = 0; y < hoogte; y += 1) {
    const rij = (y0 + y) * grijs.breedte;
    pixels.set(grijs.pixels.subarray(rij + x0, rij + x1), y * breedte);
  }
  return { breedte, hoogte, pixels };
}

// Een maatstreep aan het uiteinde x van een balk: een kolom die de balk van boven tot onder vult.
function streepAan(zw, balk, x, s) {
  const yOp = (l, k) => balk.lijnen[l].a + balk.lijnen[l].b * k;
  for (let k = Math.max(0, Math.round(x - 0.8 * s)); k <= Math.min(zw.breedte - 1, x + 0.8 * s); k += 1) {
    let zwart = 0;
    let totaal = 0;
    for (let y = Math.round(yOp(0, k)); y <= yOp(4, k); y += 1) { totaal += 1; zwart += zw.pixels[y * zw.breedte + k] ?? 0; }
    if (zwart >= totaal * 0.9) return true;
  }
  return false;
}

// Het deel zwarte pixels van x0 tot 3,5 lijnafstanden verder, in en net rond de balk: sleutel en voortekens maken het
// begin van een balk dichter dan het eind.
function dichtheid(zw, balk, x0, s) {
  const yOp = (l, k) => balk.lijnen[l].a + balk.lijnen[l].b * k;
  let zwart = 0;
  let totaal = 0;
  for (let k = Math.max(0, Math.round(x0)); k <= Math.min(zw.breedte - 1, x0 + 3.5 * s); k += 1) {
    for (let y = Math.round(yOp(0, k) - 1.2 * s); y <= yOp(4, k) + 1.2 * s; y += 1) { totaal += 1; zwart += zw.pixels[y * zw.breedte + k] ?? 0; }
  }
  return totaal ? zwart / totaal : 0;
}

// Een losse balk eindigt rechts met een maatstreep en begint links zonder (daar staat de sleutel). Is het andersom, dan
// staat het blad op zijn kop. Staan er strepen aan beide kanten (verbonden balken, oude drukken), dan beslist alleen na een
// kwartslag de sleutel: per balk hoort het begin dichter te zijn dan het eind.
function opZijnKop({ balken, zw, schaal }, gedraaid) {
  if (balken.length === 0) return false;
  const s = schaal.lijnafstand;
  const tel = (kant) => balken.filter((balk) => streepAan(zw, balk, balk[kant], s)).length;
  const links = tel('links');
  if (links < 2 || links <= balken.length / 2) return false;
  if (tel('rechts') * 2 <= links) return true;
  if (!gedraaid) return false;
  const verschil = balken.map((balk) => dichtheid(zw, balk, balk.links, s) - dichtheid(zw, balk, balk.rechts - 3.5 * s, s));
  const eindDichter = verschil.filter((v) => v < 0).length;
  return eindDichter >= 2 && eindDichter > 2 * verschil.filter((v) => v > 0).length;
}

// Per kolom het aantal pixels dat in een liggend stuk van minstens 2 lijnafstanden zit: notenlijnen, geen vlekken of haakjes.
function doorLijnen(zw, s) {
  const door = new Uint32Array(zw.breedte);
  for (let y = 0; y < zw.hoogte; y += 1) {
    const rij = y * zw.breedte;
    let begin = 0;
    for (let x = 0; x <= zw.breedte; x += 1) {
      if (x < zw.breedte && zw.pixels[rij + x]) continue;
      if (x - begin >= 2 * s) for (let k = begin; k < x; k += 1) door[k] += 1;
      begin = x + 1;
    }
  }
  return door;
}

// Het midden van de brede witte strook tussen twee bladzijden naast elkaar, of null. Een balk die doorloopt zet een lijn in
// elke kolom, dus op een gewone liggende bladzijde is er geen strook. Vlekken, haakjes en één los lijntje in de vouw mogen
// wel: een balk telt 5 lijnen, hier mogen er geen 3 door.
function witteStrook(zw, { lijnafstand: s, lijndikte }) {
  const door = doorLijnen(zw, s);
  let beste = 0;
  let midden = null;
  let lengte = 0;
  for (let x = Math.round(zw.breedte * 0.4); x < zw.breedte * 0.6; x += 1) {
    let inkt = 0;
    for (let y = 0; y < zw.hoogte; y += 1) inkt += zw.pixels[y * zw.breedte + x];
    lengte = door[x] < 3 * lijndikte && inkt <= zw.hoogte * 0.012 ? lengte + 1 : 0;
    if (lengte > beste) { beste = lengte; midden = x - Math.floor(lengte / 2); }
  }
  return beste >= 3 * s ? midden : null;
}

const doorBalk = ({ balken, zw }, y) => balken.some((balk) => {
  const x = zw.breedte / 2;
  return balk.lijnen[0].a + balk.lijnen[0].b * x <= y && balk.lijnen[4].a + balk.lijnen[4].b * x >= y;
});

// De vier bladzijden van een vel van 2 bij 2, in leesvolgorde, of null. Elke kolom moet een boven- en een onderblok hebben;
// is de ruimte daartussen maar in een van de twee te zien, dan geldt die voor allebei.
function vierBladen(blad, gevonden) {
  const x = kolomGrens(gevonden);
  if (x === null) return null;
  const kolommen = [uitsnede(blad, 0, x), uitsnede(blad, x, blad.breedte)];
  const balken = kolommen.map((kolom) => balkenVan(kolom));
  const grenzen = balken.map((gevondenInKolom) => rijGrens(gevondenInKolom));
  if (grenzen.every((y) => y === null)) return null;
  const [links, rechts] = kolommen.map((kolom, i) => {
    const y = grenzen[i] ?? grenzen[1 - i];
    return [uitsnede(kolom, 0, kolom.breedte, 0, y), uitsnede(kolom, 0, kolom.breedte, y, kolom.hoogte)];
  });
  const delen = [
    { helft: 'linksboven', ...links[0] }, { helft: 'rechtsboven', ...rechts[0] },
    { helft: 'linksonder', ...links[1] }, { helft: 'rechtsonder', ...rechts[1] },
  ];
  return delen.every((deel) => balkenVan(deel).balken.length >= 2) ? delen : null;
}

// Stroken van een blad met een andere maat dan de rest: op een gekopieerd vel staan soms een groot en een klein muziekstuk
// onder elkaar. `gevonden` heeft één schaal voor het hele blad en vindt dan alleen de balken van één maat. Een hoge strook
// zonder balken krijgt daarom een eigen zoektocht; levert die lange balken van een duidelijk andere maat, dan gaat het blad
// daar uit elkaar. Geeft de y-waarden om op te knippen (leeg: niets te knippen).
const MINSTE_STROOK = 0.15;
// In een lege, korrelige strook lijkt ruis op balken met lijnen van 4 tot 6 pixels uit elkaar; echte stukken op één vel
// verschillen hooguit een factor twee van elkaar.
const KLEINSTE_LIJNAFSTAND = 7;
const GROOTSTE_VERSCHIL = 2;

function strookGrenzen(blad, gevonden) {
  const midden = blad.breedte / 2;
  const y = (lijn) => lijn.a + lijn.b * midden;
  const vakken = (balken, bij = 0) => balken.map((balk) => [y(balk.lijnen[0]) + bij, y(balk.lijnen[4]) + bij]).sort((p, q) => p[0] - q[0]);
  const bezet = vakken(gevonden.balken);
  const grenzen = [];
  for (let i = 0; i <= bezet.length; i += 1) {
    const vrijBoven = i === 0 ? 0 : bezet[i - 1][1];
    const vrijOnder = i === bezet.length ? blad.hoogte : bezet[i][0];
    if (vrijOnder - vrijBoven < MINSTE_STROOK * blad.hoogte) continue;
    // Ruimte houden voor de noten boven en onder de gevonden balken.
    const rand = Math.round(2 * gevonden.schaal.lijnafstand);
    const y0 = Math.round(vrijBoven) + (i === 0 ? 0 : rand);
    const y1 = Math.round(vrijOnder) - (i === bezet.length ? 0 : rand);
    const eigen = balkenVan(uitsnede(blad, 0, blad.breedte, y0, y1));
    const lang = eigen.balken.filter((balk) => {
      const verhouding = balk.lijnafstand / gevonden.schaal.lijnafstand;
      return balk.lijnafstand >= KLEINSTE_LIJNAFSTAND && balk.rechts - balk.links >= blad.breedte * 0.5
        && (verhouding > 1.25 || verhouding < 0.8) && verhouding < GROOTSTE_VERSCHIL && verhouding > 1 / GROOTSTE_VERSCHIL;
    });
    if (lang.length < 2) continue;
    const eigenVakken = vakken(lang, y0);
    if (i > 0) grenzen.push(Math.round((vrijBoven + eigenVakken[0][0]) / 2));
    if (i < bezet.length) grenzen.push(Math.round((eigenVakken.at(-1)[1] + vrijOnder) / 2));
  }
  return grenzen;
}

function perMaat(blad, gevonden, graden) {
  const grenzen = gevonden.balken.length ? [0, ...strookGrenzen(blad, gevonden), blad.hoogte] : [];
  if (grenzen.length <= 2) return null;
  return grenzen.slice(1).map((y1, i) => ({
    ...uitsnede(blad, 0, blad.breedte, grenzen[i], y1), herkomst: { draai: graden, helft: `strook${i + 1}` },
  }));
}

export function zetRechtop(grijs) {
  let graden = 0;
  let blad = grijs;
  let gevonden = balkenVan(grijs);

  if (!gevonden.balken.some((balk) => balk.rechts - balk.links >= grijs.breedte * 0.5)) {
    let aantal = lengteVan(gevonden.balken) * 1.5;
    for (const kwart of [90, 270]) {
      const gedraaid = draai(grijs, kwart);
      const poging = balkenVan(gedraaid);
      // De lengte van alle balken samen, niet het aantal: een scheef gescand blad heeft in een verkeerde stand soms meer, maar
      // korte stukjes, en het goede heeft lange balken. Draaien loont pas als het ruim meer oplevert dan het blad zoals het is.
      const n = lengteVan(poging.balken);
      if (n > aantal && poging.balken.length > 0) { aantal = n; graden = kwart; blad = gedraaid; gevonden = poging; }
    }
  }
  // Een kwartslag naar links of naar rechts geeft even lange balken: of het daarna op zijn kop staat, blijkt uit de strepen en de dichtheid.
  if (opZijnKop(gevonden, graden !== 0)) {
    graden = (graden + 180) % 360;
    blad = draai(grijs, graden);
    gevonden = balkenVan(blad);
  }

  const heel = [{ ...blad, herkomst: { draai: graden, helft: null } }];
  if (gevonden.balken.length === 0) return heel;
  if (blad.breedte <= 1.2 * blad.hoogte) return perMaat(blad, gevonden, graden) ?? heel;
  const vier = vierBladen(blad, gevonden);
  if (vier) return vier.map(({ helft, ...deel }) => ({ ...deel, herkomst: { draai: graden, helft } }));
  const x = witteStrook(gevonden.zw, gevonden.schaal);
  if (x === null) return heel;
  const helften = [['links', 0, x], ['rechts', x, blad.breedte]].map(([helft, x0, x1]) => (
    { ...uitsnede(blad, x0, x1), herkomst: { draai: graden, helft } }
  ));
  return helften.every((deel) => balkenVan(deel).balken.length > 0) ? helften : heel;
}
