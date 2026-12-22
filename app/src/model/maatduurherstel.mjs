// Een maat waarvan de duur niet klopt, herstellen met wat de herkenning op het blad zag. Een vlag te weinig, een gemiste punt of een
// vlekje dat voor een kop doorging, maakt de maat te lang of te kort. Dit zoekt de goedkoopste wijziging waarmee de maat precies
// vol is. Goedkoop is wat de herkenning vaak fout doet (een zwarte kop zonder stok, een deling meer of minder, een hele groep onder
// één waardestreep); duur is wat zelden fout gaat. Ook telt mee of de ruimte tot de volgende noot bij de duur past: een lange noot
// krijgt meer plaats dan een korte. Is er geen duidelijk beste oplossing, dan blijft de maat zoals hij was (er kan een noot gemist
// zijn). Wat verandert, krijgt zekerheid 0,5 en een melding.
//
// De opbouw (opbouw.mjs, optie metLezing) geeft per element `lezing` mee: { stok, delingen, soort, score }. Dat veld gaat er
// hier altijd weer af. Geeft { partituur, meldingen }.

const ZEKERHEID = 0.5;
const MAX_WIJZIGINGEN = 3;
// Zoveel uitkomsten per telplek onthouden; de op één na beste is nodig om te zien of de beste duidelijk is.
const BREEDTE = 6;
export const INSTELLING = {
  grens: 3.6, marge: 1, ruimte: 1.5, plek: 0.6, deling: 1.6, groep: 2, los: 1, weg: 4.5, punt: 2, half: 2, rust: 2.5, rustWeg: 3.5, buren: 0.7, langer: 2.5, akkoord: 2,
};

const maatLengte = (maat) => ((maat.maatsoort?.teller ?? 4) * 1920) / (maat.maatsoort?.noemer ?? 4);
const mediaan = (rij) => (rij.length ? [...rij].sort((a, b) => a - b)[Math.floor(rij.length / 2)] : null);

// De noten (een akkoord als één geheel) en rusten van een maat op volgorde, of null als de maat te ingewikkeld is.
function delenVan(maat) {
  const delen = [];
  for (const element of maat.elementen) {
    if (element.soort !== 'noot' && element.soort !== 'rust') continue;
    if ((element.stem ?? 1) !== 1 || (element.notenbalk ?? 1) !== 1 || !element.lezing || !element.plek) return null;
    if (element.akkoord && delen.length) delen.at(-1).elementen.push(element);
    else delen.push({ element, elementen: [element], duur: element.duur, x: element.plek.x + element.plek.breedte / 2 });
  }
  delen.forEach((deel, i) => { deel.gat = (delen[i + 1]?.x ?? maat.vak?.rechts ?? NaN) - deel.x; });
  return delen;
}

const som = (delen) => delen.reduce((totaal, deel) => totaal + deel.duur, 0);

// Hoeveel ruimte een duur krijgt: ongeveer de duur tot de macht 0,6.
const plaatsVoor = (duur) => duur ** 0.6;
const regelVan = (maat) => `${maat.vak?.blad}|${maat.vak?.balk ?? maat.vak?.boven}`;

// Een duur als { basis, punt }: 720 is een kwart met punt.
function ontleed(duur) {
  for (const basis of [1920, 960, 480, 240, 120, 60]) {
    if (duur === basis) return { basis, punt: false };
    if (duur === basis * 1.5) return { basis, punt: true };
  }
  return null;
}

// De mogelijke lezingen van een deel: [{ duur, kost, weg }]. De eerste is hoe het gelezen is.
function lezingen(deel, buren, tekort, volgende) {
  const uit = [{ duur: deel.duur, kost: 0 }];
  const { element } = deel;
  const { lezing } = element;
  const nu = ontleed(deel.duur);
  if (element.tuplet || !nu || element.heleMaat) return uit;
  const k = INSTELLING;
  const erbij = (duur, kost) => {
    if (!Number.isInteger(duur) || duur < 60) return;
    const alsBuren = Boolean(buren?.includes(duur) && buren.every((b) => b === duur));
    // Aan de rand van een groep is er maar één buur; dat bewijst te weinig om een te korte maat mee te vullen.
    const veel = alsBuren && buren.length > 1;
    const extra = tekort && duur > deel.duur && !veel ? k.langer : 0;
    uit.push({ duur, kost: (alsBuren ? kost * k.buren : kost) + extra });
  };
  const maal = nu.punt ? 1.5 : 1;
  if (element.soort === 'rust') {
    if (nu.basis < 1920) erbij(nu.basis * 2 * maal, k.rust);
    if (nu.basis > 60) erbij((nu.basis / 2) * maal, k.rust);
    erbij(nu.punt ? nu.basis : nu.basis * 1.5, k.punt + 0.5);
    // Een valse rust is meestal een voorteken, en daar komt nog een noot achter. Een rust aan het eind blijft dus staan.
    if (volgende && volgende.element.soort === 'noot') uit.push({ duur: 0, kost: k.rustWeg, weg: true });
    return uit;
  }
  erbij(nu.punt ? nu.basis : nu.basis * 1.5, k.punt);
  if (nu.basis <= 480) {
    // Meer of minder waardestrepen of vlaggen; zonder stok valt er niets te delen.
    if (lezing.stok) {
      if (nu.basis > 60) erbij((nu.basis / 2) * maal, k.deling);
      if (nu.basis > 120) erbij((nu.basis / 4) * maal, k.deling * 1.8);
      if (nu.basis < 480) erbij(nu.basis * 2 * maal, k.deling);
      if (nu.basis < 240) erbij(nu.basis * 4 * maal, k.deling * 1.8);
    }
    if (nu.basis === 480) erbij(960 * maal, k.half);
  } else if (nu.basis === 960) {
    // Twee open koppen boven elkaar zijn zelden allebei een misgelezen zwarte kop.
    erbij(480 * maal, k.half + (deel.elementen.length > 1 ? k.akkoord : 0));
    erbij(1920, k.half + 0.5);
  } else erbij(960, k.half);
  const los = !lezing.stok && lezing.soort !== 'heel' && deel.elementen.every((e) => !e.lezing.stok);
  uit.push({ duur: 0, kost: los ? k.los : k.weg, weg: true });
  return uit;
}

// Past een duur op deze telplek? Een kwart begint meestal op een tel of een halve tel, niet op een zestiende.
function plekKost(start, duur) {
  const { basis } = ontleed(duur) ?? { basis: 0 };
  const raster = Math.min(basis, 480);
  if (!raster || start % raster === 0) return 0;
  return start % (raster / 2) === 0 ? INSTELLING.plek * 0.5 : INSTELLING.plek * 2;
}

// De groepen onder één waardestreep: beginplek → aantal delen.
function groepen(delen) {
  const uit = new Map();
  let begin = -1;
  delen.forEach((deel, i) => {
    if (deel.element.balk === 'begin') begin = i;
    if (deel.element.balk === 'eind' && begin >= 0) { uit.set(begin, i - begin + 1); begin = -1; }
  });
  return uit;
}

// De beste oplossingen waarmee de delen samen precies `lengte` duren: [{ kost, keuzes, wijzigingen }], goedkoopste eerst.
function zoek(delen, lengte, ruimte) {
  const groepBij = groepen(delen);
  const stand = Array.from({ length: delen.length + 1 }, () => new Map());
  stand[0].set(0, [{ kost: 0, extra: 0, keuzes: [], wijzigingen: 0 }]);
  const zet = (i, tikken, oplossing) => {
    if (tikken > lengte || oplossing.wijzigingen > MAX_WIJZIGINGEN) return;
    const rij = stand[i].get(tikken) ?? [];
    rij.push(oplossing);
    rij.sort((a, b) => a.kost - b.kost);
    if (rij.length > BREEDTE) rij.length = BREEDTE;
    stand[i].set(tikken, rij);
  };
  const ruimteKost = (deel, duur) => (ruimte && deel.gat > 0 && duur
    ? INSTELLING.ruimte * Math.min(1.5, Math.abs(Math.log(deel.gat / (ruimte * plaatsVoor(duur))))) : 0);
  // Is de maat te kort, dan is er meestal een rust of noot gemist. Een buurnoot langer maken verbergt dat, dus dat kost dan extra.
  // Behalve bij één noot die met een punt de maat vult: daar is de punt gemist.
  const tekort = som(delen) < lengte && !(delen.length === 1 && delen[0].duur * 1.5 === lengte);
  const eigen = delen.map((deel, i) => {
    const inGroep = Boolean(deel.element.balk);
    const buren = inGroep ? [delen[i - 1], delen[i + 1]].filter((b, plek) => b?.element.balk && deel.element.balk !== (plek ? 'eind' : 'begin')).map((b) => b.duur) : null;
    return lezingen(deel, buren, tekort, delen[i + 1]);
  });
  for (let i = 0; i < delen.length; i += 1) {
    for (const [tikken, rij] of stand[i]) {
      for (const tot of rij) {
        for (const keuze of eigen[i]) {
          const kost = tot.kost + keuze.kost + ruimteKost(delen[i], keuze.duur) + (keuze.weg ? 0 : plekKost(tikken, keuze.duur));
          zet(i + 1, tikken + keuze.duur, { kost, extra: tot.extra + keuze.kost, keuzes: [...tot.keuzes, keuze], wijzigingen: tot.wijzigingen + (keuze.kost ? 1 : 0) });
        }
        const lang = groepBij.get(i);
        if (!lang) continue;
        // De hele groep onder een waardestreep een deling meer of minder: één wijziging.
        for (const factor of [0.5, 2]) {
          const groep = delen.slice(i, i + lang);
          const duren = groep.map((deel) => deel.duur * factor);
          if (groep.some((deel, g) => deel.element.tuplet || !ontleed(duren[g]) || duren[g] > 360 || duren[g] < 60)) continue;
          const prijs = INSTELLING.groep + (tekort && factor === 2 ? INSTELLING.langer : 0);
          let kost = tot.kost + prijs;
          let bij = tikken;
          groep.forEach((deel, g) => { kost += ruimteKost(deel, duren[g]) + plekKost(bij, duren[g]); bij += duren[g]; });
          zet(i + lang, bij, { kost, extra: tot.extra + prijs, keuzes: [...tot.keuzes, ...duren.map((duur) => ({ duur, kost: 1 }))], wijzigingen: tot.wijzigingen + 1 });
        }
      }
    }
  }
  return stand[delen.length].get(lengte) ?? [];
}

const kaal = (partituur) => {
  for (const partij of partituur.partijen ?? []) for (const maat of partij.maten ?? []) for (const element of maat.elementen) delete element.lezing;
  return partituur;
};

// Na het weghalen van een noot of rust kloppen begin en eind van een groep onder een waardestreep niet meer altijd.
function groepHerstellen(delen) {
  let groep = [];
  const sluit = () => {
    if (groep.length === 1) for (const e of groep[0].elementen) delete e.balk;
    else groep.forEach((deel, i) => { deel.element.balk = i === 0 ? 'begin' : i === groep.length - 1 ? 'eind' : 'midden'; });
    groep = [];
  };
  for (const deel of delen) {
    const { balk } = deel.element;
    if (!balk || deel.duur > 360) { sluit(); if (balk) delete deel.element.balk; continue; }
    if (balk === 'begin') sluit();
    groep.push(deel);
    if (balk === 'eind') sluit();
  }
  sluit();
}

// Twee volle maten achter elkaar: daar is de maatstreep gemist. Tekens weglaten zou een hele maat verbergen.
function tweeMaten(delen, lengte) {
  if (som(delen) !== 2 * lengte) return false;
  let tikken = 0;
  return delen.some((deel) => { tikken += deel.duur; return tikken === lengte; });
}

export function herstelMaatduur(partituur) {
  const kopie = structuredClone(partituur);
  const meldingen = [];
  for (const partij of kopie.partijen ?? []) {
    const maten = (partij.maten ?? []).filter((maat) => !maat.verborgen && !(maat.maatrust > 1));
    const gelezen = maten.map((maat) => ({ maat, delen: delenVan(maat), lengte: maatLengte(maat) })).filter((m) => m.delen?.length);
    // Per maatsoort: past die bij minder dan de helft van de maten, dan is de maatsoort waarschijnlijk zelf fout gelezen.
    const klopt = (m) => som(m.delen) === m.lengte;
    const perLengte = new Map();
    for (const m of gelezen) {
      const t = perLengte.get(m.lengte) ?? { goed: 0, alle: 0 };
      t.alle += 1;
      if (klopt(m)) t.goed += 1;
      perLengte.set(m.lengte, t);
    }
    // Hoe ruim de noten staan, per regel uit de maten die kloppen.
    const verhoudingen = (lijst) => lijst.filter(klopt).flatMap((m) => m.delen.filter((d) => d.gat > 0).map((d) => d.gat / plaatsVoor(d.duur)));
    const alle = mediaan(verhoudingen(gelezen));
    const perRegel = new Map();
    for (const m of gelezen) perRegel.set(regelVan(m.maat), [...(perRegel.get(regelVan(m.maat)) ?? []), m]);
    for (const m of gelezen) {
      if (klopt(m) || tweeMaten(m.delen, m.lengte)) continue;
      const { goed, alle: aantal } = perLengte.get(m.lengte);
      if (aantal >= 4 && goed / aantal < 0.5) continue;
      const opRegel = verhoudingen(perRegel.get(regelVan(m.maat)));
      const [beste, tweede] = zoek(m.delen, m.lengte, opRegel.length >= 6 ? mediaan(opRegel) : alle);
      if (!beste || beste.extra > INSTELLING.grens || (tweede && tweede.kost - beste.kost < INSTELLING.marge)) continue;
      if (beste.keuzes.every((keuze) => keuze.weg)) continue;
      const weg = new Set();
      let start = 0;
      m.delen.forEach((deel, i) => {
        const keuze = beste.keuzes[i];
        for (const element of deel.elementen) {
          if (keuze.weg) weg.add(element);
          element.start = start;
          if (keuze.duur !== deel.duur) { element.duur = keuze.duur; element.zekerheid = Math.min(element.zekerheid ?? 1, ZEKERHEID); }
        }
        deel.duur = keuze.duur;
        start += keuze.duur;
      });
      m.maat.elementen = m.maat.elementen.filter((element) => !weg.has(element));
      groepHerstellen(m.delen.filter((_, i) => !beste.keuzes[i].weg));
      meldingen.push({
        soort: 'herkenning',
        ernst: 'waarschuwing',
        partij: partij.id,
        maat: m.maat.index,
        tekst: `Maat ${m.maat.nummer}: de duur klopte niet${weg.size ? `; ${weg.size === 1 ? 'een teken is' : `${weg.size} tekens zijn`} weggelaten` : '; de duur van een noot of rust is aangepast'}. Kijk na of dat klopt.`,
      });
    }
  }
  return { partituur: kaal(kopie), meldingen };
}
