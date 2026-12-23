import { zoekElement } from '/src/model/corrigeren.mjs';
import { isBrowserHerkenning } from '/src/project/originelen.mjs';
import { originelen, tekenOrigineelBlad } from '../originelen.js';

const DICHT = 'score2sound-origineel-dicht';

export function start(app) {
  const vlak = document.getElementById('origineel');
  const werkvlak = document.querySelector('.werkvlak');
  vlak.tabIndex = 0;
  vlak.setAttribute(
    'aria-label',
    'Origineel: pijltjestoetsen voor de vorige en volgende pagina',
  );
  let bron = null;
  let bronBekend = false;
  let paginaIndex = 0;
  let zoom = 100;
  let papier;
  let afbeelding;
  let paginTekst;
  let paginaNummers;
  let vorigeKnop;
  let volgendeKnop;
  let kleinerKnop;
  let groterKnop;
  let markering = null;
  let dichtKnop;
  // Standaard dicht: de partituur krijgt de volle breedte, het origineel staat achter de knop.
  let dicht = true;
  try { dicht = localStorage.getItem(DICHT) !== 'nee'; } catch {}
  // Herkend in de browser: het bewaarde bestand en de al getekende bladen (bladnummer -> belofte van een adres).
  let bestand = null;
  let adressen = new Map();
  let laadNummer = 0;

  vlak.addEventListener('keydown', (event) => {
    if (event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    event.stopPropagation();
    if (!bron) return;
    const volgendeIndex = paginaIndex + (event.key === 'ArrowRight' ? 1 : -1);
    if (volgendeIndex < 0 || volgendeIndex >= bron.bladen.length) return;
    verwijderMarkering();
    paginaIndex = volgendeIndex;
    toonPagina();
  });

  // Blijft het origineel meeschuiven, dan onder de werkbalk en niet erachter. De werkbalk komt pas na de start.
  let lintWacht = null;
  function volgLint() {
    const lint = document.querySelector('.werkvlak > .lint');
    if (lintWacht || !lint || typeof ResizeObserver !== 'function') return;
    lintWacht = new ResizeObserver(() => {
      const boven = getComputedStyle(lint).position === 'sticky' ? lint.offsetHeight : 0;
      vlak.style.top = `${boven + 8}px`;
    });
    lintWacht.observe(lint);
  }

  function verwijderMarkering() {
    markering?.remove();
    markering = null;
  }

  function toonPagina() {
    const blad = bron.bladen[paginaIndex];
    const nummer = blad ? paginaIndex + 1 : 0;
    paginTekst.textContent = `Pagina ${nummer} van ${bron.bladen.length}`;
    papier.style.width = `${zoom}%`;
    afbeelding.setAttribute('alt', `Pagina ${nummer} van het origineel`);
    zetAfbeelding(blad);
    vorigeKnop.disabled = paginaIndex <= 0;
    volgendeKnop.disabled = paginaIndex >= bron.bladen.length - 1;
    kleinerKnop.disabled = zoom <= 100;
    groterKnop.disabled = zoom >= 400;
    paginaNummers.style.overflowX = bron.bladen.length > 12 ? 'auto' : 'visible';
    paginaNummers.replaceChildren(...bron.bladen.map((blad, index) => {
      const knop = document.createElement('button');
      knop.type = 'button';
      knop.className = 'knop';
      knop.textContent = String(blad.nummer);
      knop.setAttribute('aria-label', `Pagina ${blad.nummer}`);
      knop.style.minWidth = '36px';
      knop.style.minHeight = '36px';
      knop.style.flex = '0 0 36px';
      if (index === paginaIndex) knop.setAttribute('aria-current', 'page');
      knop.addEventListener('click', () => {
        if (index !== paginaIndex) verwijderMarkering();
        paginaIndex = index;
        toonPagina();
      });
      return knop;
    }));
  }

  function zetAfbeelding(blad) {
    if (!blad || dicht) {
      afbeelding.removeAttribute('src');
      return;
    }
    if (!isBrowserHerkenning(bron.herkenning)) {
      afbeelding.setAttribute('src', `/api/herken/${encodeURIComponent(bron.herkenning)}/blad/${blad.nummer}`);
      return;
    }
    let adres = adressen.get(blad.nummer);
    if (!adres) {
      adres = tekenOrigineelBlad(bestand, blad).then((blob) => URL.createObjectURL(blob));
      adressen.set(blad.nummer, adres);
    }
    const doel = afbeelding;
    doel.dataset.blad = String(blad.nummer);
    doel.removeAttribute('src');
    adres.then((url) => {
      if (doel === afbeelding && doel.dataset.blad === String(blad.nummer)) doel.setAttribute('src', url);
    }, () => {
      if (doel === afbeelding) doel.setAttribute('alt', 'Dit blad van het origineel kon niet getoond worden.');
    });
  }

  function zetDicht() {
    vlak.classList.toggle('origineel--dicht', dicht);
    dichtKnop.textContent = dicht ? 'Origineel tonen' : 'Origineel verbergen';
    dichtKnop.setAttribute('aria-expanded', String(!dicht));
  }

  // Alleen binnen het vak van het origineel schuiven; de pagina met de noten blijft staan.
  function schuifNaar(element) {
    const houder = papier.parentElement;
    const kader = element.getBoundingClientRect();
    const buiten = houder.getBoundingClientRect();
    houder.scrollBy({
      left: kader.left + kader.width / 2 - (buiten.left + buiten.width / 2),
      top: kader.top + kader.height / 2 - (buiten.top + buiten.height / 2),
    });
  }

  function maakVlak() {
    const kop = document.createElement('h2');
    kop.textContent = 'Origineel';

    const knoppen = document.createElement('div');
    knoppen.className = 'origineel__knoppen';

    vorigeKnop = document.createElement('button');
    vorigeKnop.type = 'button';
    vorigeKnop.className = 'knop';
    vorigeKnop.textContent = 'Vorige';
    vorigeKnop.addEventListener('click', () => {
      if (paginaIndex > 0) {
        verwijderMarkering();
        paginaIndex -= 1;
        toonPagina();
      }
    });

    volgendeKnop = document.createElement('button');
    volgendeKnop.type = 'button';
    volgendeKnop.className = 'knop';
    volgendeKnop.textContent = 'Volgende';
    volgendeKnop.addEventListener('click', () => {
      if (paginaIndex < bron.bladen.length - 1) {
        verwijderMarkering();
        paginaIndex += 1;
        toonPagina();
      }
    });

    kleinerKnop = document.createElement('button');
    kleinerKnop.type = 'button';
    kleinerKnop.className = 'knop';
    kleinerKnop.textContent = 'Kleiner';
    kleinerKnop.addEventListener('click', () => {
      zoom = Math.max(100, zoom - 25);
      toonPagina();
    });

    groterKnop = document.createElement('button');
    groterKnop.type = 'button';
    groterKnop.className = 'knop';
    groterKnop.textContent = 'Groter';
    groterKnop.addEventListener('click', () => {
      zoom = Math.min(400, zoom + 25);
      toonPagina();
    });

    paginTekst = document.createElement('span');
    knoppen.append(vorigeKnop, volgendeKnop, kleinerKnop, groterKnop, paginTekst);

    dichtKnop = document.createElement('button');
    dichtKnop.type = 'button';
    dichtKnop.className = 'knop origineel__wissel';
    dichtKnop.addEventListener('click', () => {
      dicht = !dicht;
      try { localStorage.setItem(DICHT, dicht ? 'ja' : 'nee'); } catch {}
      zetDicht();
      toonPagina();
    });

    paginaNummers = document.createElement('div');
    paginaNummers.style.display = 'flex';
    paginaNummers.style.gap = '4px';
    paginaNummers.style.overflowX = bron.bladen.length > 12 ? 'auto' : 'visible';

    const bladVlak = document.createElement('div');
    bladVlak.className = 'origineel__blad';
    papier = document.createElement('div');
    papier.className = 'origineel__papier';
    afbeelding = document.createElement('img');
    papier.append(afbeelding);
    bladVlak.append(papier);
    const kopRij = document.createElement('div');
    kopRij.className = 'origineel__kop';
    kopRij.append(kop, dichtKnop);
    vlak.replaceChildren(kopRij, knoppen, paginaNummers, bladVlak);
    zetDicht();
  }

  function gaNaarBlad(nummer, metMarkering = false, plek = null) {
    const index = bron.bladen.findIndex((blad) => blad.nummer === nummer);
    if (index < 0) {
      verwijderMarkering();
      return;
    }
    if (index !== paginaIndex) verwijderMarkering();
    paginaIndex = index;
    toonPagina();

    if (!metMarkering || !plek) {
      verwijderMarkering();
      papier.parentElement.scrollTo({ top: 0, left: 0 });
      return;
    }

    verwijderMarkering();
    const blad = bron.bladen[index];
    markering = document.createElement('div');
    markering.className = 'origineel__plek';
    markering.style.left = `${Math.max(0, (plek.x / blad.breedte) * 100 - 1)}%`;
    markering.style.top = `${Math.max(0, (plek.y / blad.hoogte) * 100 - 1)}%`;
    markering.style.width = `${Math.min(100, (plek.breedte / blad.breedte) * 100 + 2)}%`;
    markering.style.height = `${Math.min(100, (plek.hoogte / blad.hoogte) * 100 + 2)}%`;
    papier.append(markering);
    // Het blad uit de browser kan nog onderweg zijn: dan schuiven zodra het er staat.
    const doel = markering;
    if (afbeelding.complete && afbeelding.naturalWidth > 0) schuifNaar(doel);
    else afbeelding.addEventListener('load', () => { if (doel.isConnected) schuifNaar(doel); }, { once: true });
  }

  function vergeetBladen() {
    for (const adres of adressen.values()) adres.then((url) => URL.revokeObjectURL(url), () => {});
    adressen = new Map();
    bestand = null;
  }

  // Herkend in de browser: eerst het bewaarde bestand ophalen. Is dat er niet (oudere projecten), dan tonen we niets.
  function toonPartituur(partituur) {
    const herkenning = partituur?.bron?.herkenning;
    const nummer = (laadNummer += 1);
    if (!partituur?.bron?.bladen?.length || !isBrowserHerkenning(herkenning) || (bestand && bron?.herkenning === herkenning)) {
      toonBron(partituur);
      return;
    }
    toonBron(null);
    originelen.haal(herkenning).then((gevonden) => {
      if (nummer !== laadNummer || !gevonden) return;
      bestand = gevonden;
      toonBron(partituur);
    }, () => {});
  }

  function toonBron(partituur) {
    if (bron && bron.herkenning !== partituur?.bron?.herkenning) vergeetBladen();
    if (!partituur?.bron?.bladen?.length) {
      werkvlak.classList.remove('met-origineel');
      vlak.replaceChildren();
      bron = null;
      bronBekend = false;
      verwijderMarkering();
      papier = null;
      afbeelding = null;
      paginTekst = null;
      paginaNummers = null;
      vorigeKnop = null;
      volgendeKnop = null;
      kleinerKnop = null;
      groterKnop = null;
      zoom = 100;
      vlak.classList.remove('origineel--dicht');
      return;
    }

    const nieuweBron = partituur.bron;
    const huidigBlad = bron?.bladen[paginaIndex]?.nummer;
    const zelfdeHerkenning = bronBekend && bron.herkenning === nieuweBron.herkenning;
    bron = nieuweBron;
    bronBekend = true;
    if (zelfdeHerkenning && huidigBlad !== undefined) {
      const index = bron.bladen.findIndex((blad) => blad.nummer === huidigBlad);
      paginaIndex = index >= 0 ? index : 0;
      if (index < 0) verwijderMarkering();
    } else {
      paginaIndex = 0;
      zoom = 100;
      verwijderMarkering();
    }

    werkvlak.classList.add('met-origineel');
    if (!papier) maakVlak();
    volgLint();
    toonPagina();
  }

  app.op('partituur', toonPartituur);
  app.op('kies-noot', ({ id }) => {
    if (id === null) {
      verwijderMarkering();
      return;
    }
    if (!app.stand.partituur) {
      verwijderMarkering();
      return;
    }
    const element = zoekElement(app.stand.partituur, id);
    if (!element?.plek) {
      verwijderMarkering();
      return;
    }
    gaNaarBlad(element.plek.blad, true, element.plek);
  });
  app.op('naar-maat', ({ partij, maat }) => {
    const partituur = app.stand.partituur;
    if (!partituur?.bron) return;
    const gekozenPartij = partij === null
      ? partituur.partijen[0]
      : partituur.partijen.find((item) => item.id === partij);
    const element = gekozenPartij?.maten[maat]?.elementen.find((item) => item.plek);
    if (element?.plek) gaNaarBlad(element.plek.blad);
    else verwijderMarkering();
  });

  toonPartituur(app.stand.partituur);
}
