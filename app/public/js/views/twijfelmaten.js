import { twijfelmaten, redenTekst } from '/src/controle/twijfelmaten.mjs';
import { keurMaatGoed } from '/src/model/corrigeren.mjs';
import { vernieuwMeldingen } from '/src/controle/meldingen.mjs';

// De maten die waarschijnlijk niet kloppen: een teller met vorige en volgende boven de partituur, en op elke zo'n maat een
// gestreept kader met een vraagteken (dus niet alleen kleur).
const SVG_NS = 'http://www.w3.org/2000/svg';

export function start(app) {
  const weergave = document.getElementById('weergave');
  const notatie = document.getElementById('weergave-notatie');
  if (!weergave || !notatie) return;

  const balk = document.createElement('div');
  balk.className = 'twijfel';
  balk.setAttribute('role', 'group');
  balk.setAttribute('aria-label', 'Maten om na te kijken');
  balk.hidden = true;

  const tekst = document.createElement('p');
  tekst.className = 'twijfel__tekst';
  tekst.setAttribute('role', 'status');
  tekst.tabIndex = -1;

  const maakKnop = (naam, label, actie) => {
    const knop = document.createElement('button');
    knop.type = 'button';
    knop.className = 'knop';
    knop.textContent = naam;
    knop.setAttribute('aria-label', label);
    knop.addEventListener('click', actie);
    return knop;
  };
  const vorige = maakKnop('Vorige', 'Vorige maat om na te kijken', () => ga(-1));
  const volgende = maakKnop('Volgende', 'Volgende maat om na te kijken', () => ga(1));
  const klopt = maakKnop('Maat klopt', 'Maat klopt: haal de markering weg', keurGoed);
  balk.append(tekst, vorige, volgende, klopt);
  weergave.insertBefore(balk, notatie);

  let lijst = [];
  let huidig = null; // maatindex van de maat die je nu bekijkt
  let project = null;
  let hadMaten = false;

  const positie = () => lijst.findIndex((item) => item.maat === huidig);

  // De balk blijft in beeld onder het vaste lint, tenzij er dan te weinig ruimte voor de muziek overblijft.
  const lint = document.getElementById('lint');
  function zetVast() {
    const boven = lint && getComputedStyle(lint).position === 'sticky' ? lint.offsetHeight : 0;
    const onder = document.getElementById('speler')?.offsetHeight ?? 0;
    const past = innerHeight - boven - onder - balk.offsetHeight >= 150;
    balk.style.position = past ? '' : 'static';
    balk.style.top = `${boven}px`;
    const vast = past ? boven + balk.offsetHeight : boven;
    // Ook elke andere sprong (scrollIntoView van de weergave, toetsenbordfocus) blijft onder het vaste lint.
    const wortel = document.documentElement.style;
    wortel.scrollPaddingTop = vast && vast < innerHeight / 2 ? `${vast}px` : '';
    wortel.scrollPaddingBottom = onder ? `${onder}px` : '';
    return vast;
  }
  if (lint && typeof ResizeObserver === 'function') {
    const kijker = new ResizeObserver(zetVast);
    kijker.observe(lint);
    kijker.observe(balk);
  }
  addEventListener('resize', zetVast);

  function werkBij() {
    const { partituur } = app.stand;
    if (app.stand.project !== project) {
      project = app.stand.project;
      huidig = null;
      hadMaten = false;
    }
    lijst = partituur ? twijfelmaten(partituur) : [];
    if (lijst.length) hadMaten = true;
    else if (partituur?.bron?.herkenning === undefined || partituur.nagekeken) hadMaten = false;
    toon();
    markeer();
  }

  function toon() {
    balk.hidden = !lijst.length && !hadMaten;
    for (const knop of [vorige, volgende, klopt]) knop.hidden = !lijst.length;
    let nieuw;
    const p = positie();
    if (!lijst.length) nieuw = 'Alle gemarkeerde maten zijn nagekeken.';
    else if (p === -1) nieuw = `${lijst.length} ${lijst.length === 1 ? 'maat' : 'maten'} nakijken`;
    else nieuw = `${p + 1} van ${lijst.length} ${lijst.length === 1 ? 'maat' : 'maten'} nakijken. Maat ${lijst[p].nummer}: ${redenTekst(lijst[p].reden)}.`;
    if (tekst.textContent !== nieuw) tekst.textContent = nieuw;
    klopt.disabled = p === -1;
  }

  // Zet een kader op elke getekende maat die in de lijst staat. De maat volgt uit de id's van de noten en rusten erin.
  function markeer() {
    for (const oud of notatie.querySelectorAll('.twijfel-markering')) oud.remove();
    if (!lijst.length) return;
    const gezocht = new Map(lijst.map((item) => [item.maat, item]));
    for (const maat of notatie.querySelectorAll('g.measure')) {
      const id = maat.querySelector('[id^="n-"]')?.id;
      const item = id && gezocht.get(Number(id.split('-').at(-2)));
      if (!item) continue;
      const vak = maat.getBBox();
      if (!vak.width) continue;
      const groep = document.createElementNS(SVG_NS, 'g');
      groep.setAttribute('class', `twijfel-markering${item.maat === huidig ? ' twijfel-markering--huidig' : ''}`);
      groep.dataset.maat = String(item.maat);
      const titel = document.createElementNS(SVG_NS, 'title');
      titel.textContent = `Maat ${item.nummer} nakijken: ${redenTekst(item.reden)}`;
      const kader = document.createElementNS(SVG_NS, 'rect');
      for (const [naam, waarde] of [['x', vak.x], ['y', vak.y - 60], ['width', vak.width], ['height', vak.height + 120]]) kader.setAttribute(naam, waarde);
      const rondje = document.createElementNS(SVG_NS, 'circle');
      const straal = 170;
      for (const [naam, waarde] of [['cx', vak.x + straal], ['cy', vak.y - 60 - straal], ['r', straal]]) rondje.setAttribute(naam, waarde);
      const teken = document.createElementNS(SVG_NS, 'text');
      teken.setAttribute('x', vak.x + straal);
      teken.setAttribute('y', vak.y - 60 - straal);
      teken.textContent = '?';
      groep.append(titel, kader, rondje, teken);
      maat.after(groep);
    }
  }

  function toonMaat() {
    const item = lijst[positie()];
    if (!item) return;
    app.meld('kies-maat', { maat: item.maat, tot: item.maat });
    toon();
    markeer();
    const kader = notatie.querySelector(`.twijfel-markering[data-maat="${item.maat}"]`);
    if (!kader) return app.meld('naar-maat', { partij: item.partijen[0], maat: item.maat });
    const rustig = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Zelf uitrekenen: de maat moet onder het lint en de balk uitkomen, niet in het midden van het venster erachter.
    // Even wachten: het lint krijgt na het kiezen van een maat pas later zijn nieuwe hoogte.
    setTimeout(() => {
      const nu = notatie.querySelector(`.twijfel-markering[data-maat="${item.maat}"]`) ?? kader;
      scrollBy({ top: nu.getBoundingClientRect().top - zetVast() - 24, behavior: rustig ? 'auto' : 'smooth' });
    }, 150);
  }

  function ga(richting) {
    if (!lijst.length) return;
    const p = positie();
    let doel;
    if (p !== -1) doel = lijst[(p + richting + lijst.length) % lijst.length];
    else if (richting > 0) doel = lijst.find((item) => item.maat > (huidig ?? -1)) ?? lijst[0];
    else doel = lijst.findLast((item) => item.maat < (huidig ?? Infinity)) ?? lijst.at(-1);
    huidig = doel.maat;
    toonMaat();
  }

  function keurGoed() {
    const item = lijst[positie()];
    if (!item) return;
    const oud = app.stand.partituur;
    const nieuw = item.partijen.reduce((partituur, id) => keurMaatGoed(partituur, id, item.maat), oud);
    app.zet({ partituur: nieuw, meldingen: vernieuwMeldingen(app.stand.meldingen, nieuw, oud) });
    // app.zet heeft de lijst al bijgewerkt: door naar de volgende, met de toetsenbordfocus op dezelfde plek.
    if (lijst.length) ga(1);
    else tekst.focus();
    if (lijst.length) klopt.focus({ preventScroll: true });
  }

  app.op('partituur', werkBij);
  app.op('kies-maat', ({ maat }) => {
    if (maat === huidig || !lijst.some((item) => item.maat === maat)) return;
    huidig = maat;
    toon();
    markeer();
  });
  // Na elke nieuwe tekening opnieuw markeren. Onze eigen kaders tellen niet mee, anders blijft dit zichzelf aanroepen.
  new MutationObserver((wijzigingen) => {
    const nieuwGetekend = wijzigingen.some((w) => [...w.addedNodes].some((n) => n.classList?.contains('bladmuziek')));
    if (nieuwGetekend) markeer();
  }).observe(notatie, { childList: true });
  werkBij();
}
