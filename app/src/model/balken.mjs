// Automatische waardestrepen, alleen voor de weergave: waar de partituur zelf geen balken noemt,
// worden achtsten en korter per tel gegroepeerd. Het model en de export veranderen niet.
const KWART = 480;
const ACHTSTE = 240;

// Een triool duurt twee derde van zijn geschreven waarde; alles onder de kwart krijgt een vlag of balk.
const balkbaar = (element) => element.soort === 'noot' && element.duur < KWART
  && !(element.tuplet && element.duur * element.tuplet.aantal / element.tuplet.normaal >= KWART);

// elementen: de noten en rusten van een stem, op volgorde. Geeft Map element -> 'begin' | 'midden' | 'eind'.
export function autoBalken(maat, elementen) {
  const uit = new Map();
  if (elementen.some((element) => element.balk)) return uit;
  const { teller = 4, noemer = 4 } = maat.maatsoort ?? {};
  const nominaal = teller * 1920 / noemer;
  const reeks = elementen.filter((element) => !element.akkoord && !element.voorslag);
  const einde = Math.max(0, ...reeks.map((element) => element.start + element.duur));
  // Een opmaat telt vanaf het einde van de maat.
  const schuif = maat.index === 0 && einde > 0 && einde < nominaal ? nominaal - einde : 0;
  const samengesteld = noemer === 8 && teller % 3 === 0;
  const gewoneAchtste = (element) => element.duur === ACHTSTE && !element.tuplet && element.soort === 'noot';
  const alleenAchtsten = teller === 3 && noemer === 4 && reeks.length === 6 && reeks.every(gewoneAchtste);
  const halveMaat = (teller === 4 && noemer === 4) || (teller === 2 && noemer === 2);

  const venster = (element) => {
    const plek = element.start + schuif;
    if (samengesteld) return Math.floor(plek / (3 * ACHTSTE));
    if (alleenAchtsten) return 0;
    if (halveMaat) {
      const helft = Math.floor(plek / (2 * KWART));
      const fijn = reeks.some((ander) => Math.floor((ander.start + schuif) / (2 * KWART)) === helft
        && ander.duur < KWART && (ander.duur < ACHTSTE || ander.tuplet));
      if (!fijn) return `h${helft}`;
    }
    return Math.floor(plek / KWART);
  };

  let groep = [];
  const sluit = () => {
    if (groep.length > 1) groep.forEach((element, i) => uit.set(element, i === 0 ? 'begin' : i === groep.length - 1 ? 'eind' : 'midden'));
    groep = [];
  };
  for (const element of reeks) {
    const vorige = groep.at(-1);
    if (vorige && (venster(vorige) !== venster(element) || vorige.start + vorige.duur !== element.start
      || vorige.notenbalk !== element.notenbalk)) sluit();
    if (balkbaar(element)) groep.push(element);
    else sluit();
  }
  sluit();
  return uit;
}
