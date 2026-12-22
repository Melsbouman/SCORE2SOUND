// Noten opnieuw over de maten verdelen na een andere maatsoort, zoals MuseScore dat doet: alle noten en rusten van het
// stuk tot de volgende wissel komen achter elkaar, en wat over een maatstreep valt wordt met een overbinding gesplitst.
// Lukt dat niet zonder iets kwijt te raken, dan verandert er niets en zegt de foutmelding waarom.
import { maatLengte } from './duur.mjs';
import { maakRustduren } from './maatduur.mjs';
import { totDeVolgendeWissel } from './maten-bewerken.mjs';

const isDeel = (element) => (element.soort === 'noot' || element.soort === 'rust') && element.duur > 0;
const einde = (maat) => maat.elementen.filter(isDeel).reduce((max, element) => Math.max(max, element.start + element.duur), 0);

// De maten die samen herverdeeld worden: dezelfde maatsoort, toonsoort en sleutels, zonder opmaat.
function stuk(partituur, van) {
  const eerste = partituur.partijen[0]?.maten;
  if (!eerste?.[van]) return null;
  const begin = eerste[van].opmaat ? van + 1 : van;
  if (!eerste[begin]) return null;
  let tot = eerste.length - 1;
  for (const partij of partituur.partijen) {
    for (const veld of ['maatsoort', 'toonsoort', 'sleutels']) {
      tot = Math.min(tot, totDeVolgendeWissel(partij.maten, begin, veld));
    }
  }
  return { begin, tot };
}

const lengteVan = (partituur, positie) => Math.max(...partituur.partijen.map((partij) => einde(partij.maten[positie])));

// Hoeveel maten vanaf `van` (tot de volgende wissel) niet precies in hun maatsoort passen.
export function aantalNietPassend(partituur, van) {
  const bereik = stuk(partituur, van);
  if (!bereik) return 0;
  let aantal = 0;
  for (let positie = bereik.begin; positie <= bereik.tot; positie += 1) {
    const maat = partituur.partijen[0].maten[positie];
    if (lengteVan(partituur, positie) !== maatLengte(maat.maatsoort)) aantal += 1;
  }
  return aantal;
}

function stukjes(deel, lengte) {
  const uit = [];
  let start = deel.start;
  const slot = deel.start + deel.element.duur;
  while (start < slot) {
    const grens = (Math.floor(start / lengte) + 1) * lengte;
    const duur = Math.min(slot, grens) - start;
    if (duur === deel.element.duur) return [{ start, element: structuredClone(deel.element) }];
    if (deel.element.tuplet) throw new Error('Een triool of andere tuplet zou over een maatstreep vallen.');
    for (const deelduur of maakRustduren(duur)) {
      uit.push({ start, element: { ...structuredClone(deel.element), duur: deelduur } });
      start += deelduur;
    }
  }
  uit.forEach(({ element }, index) => {
    const eerste = index === 0;
    const laatste = index === uit.length - 1;
    delete element.balk;
    delete element.heleMaat;
    if (!eerste) delete element.plek;
    if (element.soort !== 'noot') return;
    element.overbinding = {
      begin: laatste ? Boolean(deel.element.overbinding?.begin) : true,
      eind: eerste ? Boolean(deel.element.overbinding?.eind) : true,
    };
    if (element.legato) element.legato = { begin: eerste && element.legato.begin, eind: laatste && element.legato.eind };
    if (!eerste) {
      element.articulaties = [];
      element.versiering = null;
    }
    if (!laatste) delete element.fermate;
  });
  return uit;
}

const balkVan = (element) => `${element.notenbalk ?? 1}/${element.stem ?? 1}`;

// Een waardestreep die door de nieuwe maatstreep niet meer heel is, gaat weg.
function herstelBalken(elementen) {
  const perStem = new Map();
  for (const element of elementen) {
    if (element.soort !== 'noot' || element.duur <= 0 || element.akkoord) continue;
    perStem.set(balkVan(element), [...(perStem.get(balkVan(element)) ?? []), element]);
  }
  for (const reeks of perStem.values()) {
    let open = [];
    for (const element of reeks) {
      if (element.balk === 'begin') { open.forEach((n) => delete n.balk); open = [element]; }
      else if (element.balk && open.length) {
        open.push(element);
        if (element.balk === 'eind') open = [];
      } else {
        open.forEach((n) => delete n.balk);
        open = [];
        delete element.balk;
      }
    }
    open.forEach((n) => delete n.balk);
  }
}

function herverdeelPartij(maten, { begin, tot }, lengtes, lengte, aantal) {
  const oud = maten.slice(begin, tot + 1);
  const starts = lengtes.reduce((lijst, item) => [...lijst, lijst.at(-1) + item], [0]);
  const totaal = starts.at(-1);
  const bakken = Array.from({ length: aantal }, () => []);
  const stemmen = new Map();

  oud.forEach((maat, index) => {
    for (const element of maat.elementen) {
      const start = starts[index] + element.start;
      if (!isDeel(element)) {
        // Aanwijzingen en voorslagen gaan mee op hun plek in de tijd.
        const bak = Math.min(Math.floor(start / lengte), aantal - 1);
        bakken[bak].push({ ...structuredClone(element), start: start - bak * lengte });
        continue;
      }
      const sleutel = balkVan(element);
      if (!stemmen.has(sleutel)) stemmen.set(sleutel, []);
      // Een rust over de hele maat vult de maat, ook als die langer of korter is dan de rust zelf.
      const duur = element.heleMaat ? lengtes[index] : element.duur;
      stemmen.get(sleutel).push({ start, element: { ...element, duur, heleMaat: false } });
    }
  });

  const eersteStem = [...stemmen.keys()].sort()[0] ?? '1/1';
  if (!stemmen.has(eersteStem)) stemmen.set(eersteStem, []);
  for (const [sleutel, delen] of stemmen) {
    const [notenbalk, stem] = sleutel.split('/').map(Number);
    const perBak = bakken.map(() => []);
    for (const deel of delen) {
      for (const { start, element } of stukjes(deel, lengte)) {
        const bak = Math.floor(start / lengte);
        perBak[bak].push({ ...element, start: start - bak * lengte });
      }
    }
    perBak.forEach((elementen, bak) => {
      if (sleutel !== eersteStem && !elementen.length) return;
      const rust = (start, duur) => ({ soort: 'rust', start, duur, stem, notenbalk, heleMaat: false, zekerheid: 1 });
      if (elementen.every((element) => element.soort === 'rust')) {
        bakken[bak].push({ ...rust(0, lengte), heleMaat: true });
        return;
      }
      const gaten = [];
      let positie = 0;
      const vulTot = (grens) => {
        for (const duur of maakRustduren(Math.max(0, grens - positie))) {
          gaten.push(rust(positie, duur));
          positie += duur;
        }
      };
      for (const element of elementen) {
        vulTot(element.start);
        positie = Math.max(positie, element.start + element.duur);
      }
      vulTot(lengte);
      bakken[bak].push(...elementen, ...gaten);
    });
  }

  // Wat op een maatstreep staat, moet weer op een maatstreep uitkomen.
  const opStreep = (tik) => tik % lengte === 0 || tik === totaal;
  const nieuw = bakken.map((elementen, bak) => {
    const bron = Math.max(0, starts.findLastIndex((start, index) => index < oud.length && start <= bak * lengte));
    const maat = structuredClone(oud[bron]);
    for (const veld of ['plek', 'vak', 'gedruktNummer', 'verlorenRust', 'maatstreep', 'regelbegin', 'paginabegin']) delete maat[veld];
    maat.opmaat = false;
    maat.tempo = null;
    maat.herhaling = { begin: false, eind: false, keer: 2 };
    // Op start, dan op stem; aanwijzingen en voorslagen voor de noot op dezelfde tik (model.md).
    elementen.sort((a, b) => a.start - b.start || Number(isDeel(a)) - Number(isDeel(b)) || (a.stem ?? 0) - (b.stem ?? 0));
    herstelBalken(elementen);
    maat.elementen = elementen;
    return maat;
  });
  oud.forEach((maat, index) => {
    const beginBak = Math.min(Math.floor(starts[index] / lengte), aantal - 1);
    const eindBak = starts[index + 1] === totaal ? aantal - 1 : starts[index + 1] / lengte - 1;
    for (const veld of ['regelbegin', 'paginabegin']) if (maat[veld]) nieuw[beginBak][veld] = true;
    if (maat.tempo) nieuw[beginBak].tempo = maat.tempo;
    if (maat.herhaling?.begin) {
      if (!opStreep(starts[index])) throw new Error('Een herhaalteken zou midden in een maat komen.');
      nieuw[beginBak].herhaling.begin = true;
    }
    if (maat.herhaling?.eind || maat.maatstreep) {
      if (!opStreep(starts[index + 1])) throw new Error('Een herhaalteken of dubbele streep zou midden in een maat komen.');
      if (maat.herhaling?.eind) Object.assign(nieuw[eindBak].herhaling, { eind: true, keer: maat.herhaling.keer });
      if (maat.maatstreep) nieuw[eindBak].maatstreep = maat.maatstreep;
    }
  });

  const nummer = /^\d+$/.test(oud[0].nummer) ? Number(oud[0].nummer) : null;
  nieuw.forEach((maat, index) => { maat.nummer = String((nummer ?? begin + 1) + index); });
  for (const maat of maten.slice(tot + 1)) {
    if (/^\d+$/.test(maat.nummer)) maat.nummer = String(Number(maat.nummer) + aantal - oud.length);
  }
  maten.splice(begin, oud.length, ...nieuw);
  maten.forEach((maat, index) => { maat.index = index; });
}

export function herverdeelMaten(partituur, van) {
  const bereik = stuk(partituur, van);
  if (!bereik) return partituur;
  const eerste = partituur.partijen[0].maten;
  if (partituur.partijen.some((partij) => partij.maten.length !== eerste.length)) {
    throw new Error('De partijen hebben niet evenveel maten.');
  }
  const inStuk = partituur.partijen.flatMap((partij) => partij.maten.slice(bereik.begin, bereik.tot + 1));
  if (inStuk.some((maat) => maat.maatrust || maat.verborgen)) throw new Error('Er staat een meermaatsrust in dit stuk.');
  if (inStuk.some((maat) => maat.volta || maat.sprong)) throw new Error('Er staat een hokje, segno of coda in dit stuk.');

  const lengte = maatLengte(eerste[bereik.begin].maatsoort);
  const lengtes = [];
  for (let positie = bereik.begin; positie <= bereik.tot; positie += 1) {
    lengtes.push(lengteVan(partituur, positie) || lengte);
  }
  const aantal = Math.ceil(lengtes.reduce((som, item) => som + item, 0) / lengte);
  const kopie = structuredClone(partituur);
  for (const partij of kopie.partijen) herverdeelPartij(partij.maten, bereik, lengtes, lengte, aantal);
  return kopie;
}
