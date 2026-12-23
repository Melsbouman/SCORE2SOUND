// Noten zetten met de muis: in de invoerstand zet een klik op een rust een noot op die plek en hoogte,
// en een klik boven of onder een noot voegt een akkoordtoon toe. Stem en balk volgen wat je aanklikt.
// Los van de editor: de stand en de duur komen uit de regel "Duur: ...", de cursor verschuift via 'klik-noot'.
import { zetNootOpKlik } from '../../src/model/muisinvoer.mjs';
import { leesId } from '../../src/model/corrigeren.mjs';
import { vernieuwMeldingen } from '../../src/controle/meldingen.mjs';

const DUREN = { zestiende: 120, achtste: 240, kwart: 480, half: 960, heel: 1920 };

export function duurUitStatus(tekst) {
  const delen = /^Duur: (\S+?)( met punt)?,/.exec(tekst ?? '');
  const duur = DUREN[delen?.[1]];
  return duur ? duur * (delen[2] ? 1.5 : 1) : null;
}

// De vijf lijnen van een notenbalk op het scherm: { boven, onder, links, rechts }.
function lijnen(balk) {
  const kaders = [...balk.querySelectorAll(':scope > path')].slice(0, 5).map((pad) => pad.getBoundingClientRect());
  if (kaders.length < 5) return null;
  return { boven: kaders[0].top, onder: kaders[4].top, links: kaders[0].left, rechts: kaders[0].right };
}

// De rust of noot onder de klik in een laag (stem) van de balk, met de hoogte ervan.
function doelInLaag(laag, maat, x, y) {
  const elementen = [...laag.querySelectorAll('g.note[id^="n-"], g.rest[id^="n-"], g.mRest[id^="n-"]')]
    .map((element) => ({ element, kader: (element.matches('g.note') && element.querySelector('.notehead')
      || element).getBoundingClientRect() }))
    .sort((a, b) => a.kader.left - b.kader.left);
  if (!elementen.length) return null;
  const heleMaat = elementen.length === 1 && elementen[0].element.matches('g.mRest');
  let index = elementen.findLastIndex((item) => x >= item.kader.left - 4);
  if (index < 0 && heleMaat) index = 0;
  const gekozen = elementen[index];
  if (!gekozen) return null;
  if (gekozen.element.matches('g.note') && x > gekozen.kader.right + 4) return null;
  const links = heleMaat ? maat.links : gekozen.kader.left - 4;
  const rechts = elementen[index + 1]?.kader.left ?? maat.rechts;
  return {
    id: gekozen.element.id,
    fractie: (x - links) / (rechts - links),
    afstand: heleMaat ? Infinity : Math.abs(y - (gekozen.kader.top + gekozen.kader.bottom) / 2),
  };
}

// De balk en de rust of noot onder de klik; null als daar niets staat (dan doet de gewone klik zijn werk).
function klikDoel(vlak, x, y) {
  for (const balk of vlak.querySelectorAll('g.measure g.staff')) {
    const maat = lijnen(balk);
    if (!maat || x < maat.links || x > maat.rechts) continue;
    const ruimte = maat.onder - maat.boven;
    if (y < maat.boven - ruimte || y > maat.onder + ruimte) continue;
    const lagen = [...balk.querySelectorAll(':scope > g.layer')];
    const doelen = (lagen.length ? lagen : [balk]).map((laag) => doelInLaag(laag, maat, x, y)).filter(Boolean);
    if (!doelen.length) continue;
    const doel = doelen.reduce((beste, kandidaat) => (kandidaat.afstand < beste.afstand ? kandidaat : beste));
    return { id: doel.id, fractie: doel.fractie, stappen: Math.round((maat.onder - y) / (ruimte / 8)) };
  }
  return null;
}

export function startMuisInvoer(app, { vlak, pagina = document } = {}) {
  vlak?.addEventListener('click', (gebeurtenis) => {
    const status = pagina.querySelector('.editor__invoerstatus');
    const duur = status && duurUitStatus(status.textContent);
    if (!duur || gebeurtenis.shiftKey) return;
    const doel = klikDoel(vlak, gebeurtenis.clientX, gebeurtenis.clientY);
    const plaats = doel && leesId(doel.id);
    const element = plaats && app.stand.partituur?.partijen.find((partij) => partij.id === plaats.partijId)
      ?.maten[plaats.maatIndex]?.elementen[plaats.elementIndex];
    if ((element?.soort !== 'rust' && element?.soort !== 'noot') || element.voorslag) return;
    let gezet;
    try {
      gezet = zetNootOpKlik(app.stand.partituur, {
        partijId: plaats.partijId, maatIndex: plaats.maatIndex, doel: element,
        fractie: doel.fractie, stappen: doel.stappen, duur,
      });
    } catch (fout) {
      // Past de noot niet (bijvoorbeeld in een triool), dan doet de gewone klik zijn werk: de cursor gaat erheen.
      console.warn(fout.message);
      return;
    }
    if (!gezet) return;
    gebeurtenis.stopPropagation();
    const meldingen = vernieuwMeldingen(app.stand.meldingen, gezet.partituur, app.stand.partituur);
    app.zet({ partituur: gezet.partituur, meldingen });
    if (gezet.volgende) app.meld('klik-noot', { id: gezet.volgende });
  }, true);
}
