// Herkenning: welke maatsoort geldt in welke maat? kop.mjs leest maatsoorten van het blad, soms onzeker (`opties`), soms fout
// (een herhalingshokje dat op 5/2 lijkt) en soms helemaal niet (een 4/4 na één maat 2/4). Eén zo'n fout bederft alle maten tot
// de volgende maatsoort. Daarom kiezen we de reeks maatsoorten voor het hele stuk tegelijk: wat er gelezen is telt zwaar, en
// een maat waarvan de gelezen duren samen niet in de maatsoort passen kost ook iets. De goedkoopste reeks wint (Viterbi).

const KWART = 480;
const lengteVan = (m) => (m.teller * 4 * KWART) / m.noemer;
const sleutelVan = (m) => `${m.teller}/${m.noemer}`;

// Maatsoorten die zonder lezing mogen; verder alleen wat ergens in het stuk gelezen is.
const GEWOON = [{ teller: 4, noemer: 4 }, { teller: 3, noemer: 4 }, { teller: 2, noemer: 4 }, { teller: 6, noemer: 8 }];

const KOSTEN = {
  past: 1, // een maat met inhoud die niet precies in de maatsoort past
  zekerNegeren: 3, // een zekere lezing negeren en de maatsoort van ervoor houden
  bevestigd: 2, // extra om te negeren als de maat erna precies even lang is als wat er gelezen is
  zekerOptie: 2, // bij een zekere lezing toch iets nemen wat er ook op lijkt
  optie: 0.5, // een onzekere lezing volgen (de volgende opties iets duurder)
  optieVerder: 0.1,
  onzekerNegeren: 0.4,
  eerdereLezing: 0.5, // een andere lezing op dezelfde plek
  bekend: 5, // wisselen zonder lezing, naar een maatsoort die ergens in het stuk gelezen is
  nieuw: 8, // en naar een die nergens gelezen is
  begin: 1, // beginnen zonder lezing in iets anders dan 4/4
};

// De lengte van een maat zoals gelezen, of null als die niets zegt (leeg, hele rust, meermaatsrust).
function gemeten(maat) {
  if (maat.verborgen || maat.maatrust || !maat.elementen.length || maat.elementen.some((e) => e.heleMaat)) return null;
  return maat.elementen.reduce((max, e) => Math.max(max, e.start + e.duur), 0);
}

// maten: de maten van de opbouw; grenzen: [{ vanaf, maatsoort?, opties? }] in volgorde: waar iets gelezen is, met de
// zekere maatsoort of alleen opties. Past maat.maatsoort aan, en de rusten die de hele maat vullen.
export function kiesMaatsoorten(maten, grenzen, kosten = KOSTEN) {
  if (!maten.length) return;
  const toestanden = new Map();
  const bij = (m, gelezen) => {
    const s = sleutelVan(m);
    if (!toestanden.has(s)) toestanden.set(s, { teller: m.teller, noemer: m.noemer, lengte: lengteVan(m), gelezen: false });
    if (gelezen) toestanden.get(s).gelezen = true;
  };
  for (const m of GEWOON) bij(m, false);
  const perMaat = new Map();
  for (const grens of grenzen) {
    if (grens.vanaf >= maten.length) continue;
    if (grens.maatsoort) bij(grens.maatsoort, true);
    for (const optie of grens.opties ?? []) bij(optie, false);
    if (!perMaat.has(grens.vanaf)) perMaat.set(grens.vanaf, []);
    perMaat.get(grens.vanaf).push(grens);
  }
  const namen = [...toestanden.keys()];
  // Wat het kost om bij maat i in toestand s te komen vanuit `van`.
  const overgang = (i, van, s) => {
    const lezingen = perMaat.get(i);
    const zonder = van === s ? 0 : i === 0 ? kosten.begin : toestanden.get(s).gelezen ? kosten.bekend : kosten.nieuw;
    if (!lezingen) return zonder;
    let laagste = Infinity;
    let negeren = 0;
    lezingen.forEach((lezing, l) => {
      const extra = l === lezingen.length - 1 ? 0 : kosten.eerdereLezing;
      const klopt = lezing.maatsoort && gemeten(maten[i]) === lengteVan(lezing.maatsoort);
      negeren = Math.max(negeren, lezing.maatsoort ? kosten.zekerNegeren + (klopt ? kosten.bevestigd : 0) : kosten.onzekerNegeren);
      if (lezing.maatsoort && sleutelVan(lezing.maatsoort) === s) laagste = Math.min(laagste, extra);
      const plek = (lezing.opties ?? []).findIndex((o) => sleutelVan(o) === s);
      if (plek >= 0) laagste = Math.min(laagste, extra + (lezing.maatsoort ? kosten.zekerOptie : kosten.optie) + plek * kosten.optieVerder);
    });
    return Math.min(laagste, negeren + zonder);
  };
  let stand = namen.map((s) => overgang(0, '4/4', s));
  const herkomst = [];
  maten.forEach((maat, i) => {
    const lengte = gemeten(maat);
    if (i > 0) {
      const terug = [];
      stand = namen.map((s, n) => {
        let beste = n;
        let laagste = Infinity;
        namen.forEach((van, v) => {
          const totaal = stand[v] + overgang(i, van, s);
          if (totaal < laagste || (totaal === laagste && v === n)) { laagste = totaal; beste = v; }
        });
        terug.push(beste);
        return laagste;
      });
      herkomst.push(terug);
    }
    if (lengte !== null) stand = stand.map((k, n) => k + (toestanden.get(namen[n]).lengte === lengte ? 0 : kosten.past));
  });
  let n = stand.indexOf(Math.min(...stand));
  const gekozen = [];
  for (let i = maten.length - 1; i >= 0; i -= 1) {
    gekozen[i] = namen[n];
    if (i > 0) n = herkomst[i - 1][n];
  }
  // Het teken C of doorgestreepte C hoort bij de laatste lezing van die maatsoort.
  const symbolen = new Map();
  maten.forEach((maat, i) => {
    for (const lezing of perMaat.get(i) ?? []) if (lezing.maatsoort) symbolen.set(sleutelVan(lezing.maatsoort), lezing.maatsoort.symbool);
    const { teller, noemer, lengte } = toestanden.get(gekozen[i]);
    const symbool = symbolen.get(gekozen[i]);
    maat.maatsoort = symbool ? { teller, noemer, symbool } : { teller, noemer };
    for (const e of maat.elementen) if (e.heleMaat) e.duur = lengte;
  });
}
