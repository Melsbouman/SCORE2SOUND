// Shift-klik kiest alles tussen twee noten; Ctrl+C, Ctrl+X en Ctrl+V kopiëren, knippen en plakken die reeks.
// Los van de editor: die volgt de keuze via 'kies-noot' en maakt de wijziging ongedaan via 'partituur'.
import { bereikIds, knipNoten, kopieerNoten, plakNoten } from '../../src/model/noten-plakken.mjs';
import { vernieuwMeldingen } from '../../src/controle/meldingen.mjs';

export function startNootKlembord(app, { pagina = document, adres = window.location } = {}) {
  let anker = null;
  let ids = [];
  let klembord = null;
  let bereik = null;

  app.op('kies-noot', (keuze) => {
    const { id = null, shiftKey } = keuze ?? {};
    if (shiftKey && id && anker) {
      const reeks = bereikIds(app.stand.partituur, anker, id);
      if (reeks) {
        queueMicrotask(() => {
          bereik = reeks;
          app.meld('kies-noot', { id, ids: reeks });
        });
        return;
      }
    }
    const eigen = bereik !== null && keuze.ids === bereik;
    ids = Array.isArray(keuze?.ids) ? keuze.ids : id ? [id] : [];
    if (!eigen) anker = id;
    bereik = null;
  });

  app.op('maten-gekopieerd', () => { klembord = null; });

  function toonFout(tekst) {
    const balk = pagina.createElement('p');
    balk.className = 'nootklembord__fout';
    balk.setAttribute('role', 'alert');
    balk.textContent = tekst;
    pagina.body.append(balk);
    setTimeout(() => balk.remove(), 6000);
  }

  // Na een wijziging kiest de editor het eerste element op de oude plek.
  function zet(partituur, id) {
    const vorige = app.stand.partituur;
    const [, maatIndex, elementIndex] = id.match(/-(\d+)-(\d+)$/).map(Number);
    const partijId = id.slice(2, id.lastIndexOf('-', id.lastIndexOf('-') - 1));
    const vindMaat = (stuk) => stuk.partijen.find((partij) => partij.id === partijId).maten[maatIndex];
    const oud = vindMaat(vorige).elementen[elementIndex];
    const index = vindMaat(partituur).elementen.findIndex((element) => element.start === oud.start
      && element.stem === oud.stem && element.notenbalk === oud.notenbalk
      && (element.soort === 'noot' || element.soort === 'rust') && !element.voorslag);
    app.zet({ partituur, meldingen: vernieuwMeldingen(app.stand.meldingen, partituur, vorige) });
    app.meld('kies-noot', { id: index < 0 ? null : `n-${partijId}-${maatIndex}-${index}` });
  }

  const eersteId = () => [...ids].sort((a, b) => {
    const plek = (id) => id.split('-').slice(-2).map(Number);
    return plek(a)[0] - plek(b)[0] || plek(a)[1] - plek(b)[1];
  })[0];

  pagina.addEventListener('keydown', (gebeurtenis) => {
    const toets = gebeurtenis.key.toLowerCase();
    if (!(gebeurtenis.ctrlKey || gebeurtenis.metaKey) || gebeurtenis.altKey || !['c', 'x', 'v'].includes(toets)) return;
    if (adres.hash !== '#bewerken' || !app.stand.partituur || !ids.length) return;
    if (gebeurtenis.target?.closest?.('input, select, textarea, [contenteditable="true"]')) return;
    if (toets === 'v' && !klembord) return;
    // In de invoerstand plakt de editor zelf maten; daar is de gekozen noot geen doel.
    if (pagina.querySelector?.('.editor__invoerstatus')?.textContent.startsWith('Duur:')) return;
    try {
      if (toets === 'c') {
        const kopie = kopieerNoten(app.stand.partituur, ids);
        if (!kopie) return;
        klembord = kopie;
      } else if (toets === 'x') {
        const geknipt = knipNoten(app.stand.partituur, ids);
        if (!geknipt) return;
        klembord = geknipt.klembord;
        zet(geknipt.partituur, eersteId());
      } else {
        const doel = eersteId();
        const nieuw = plakNoten(app.stand.partituur, doel, klembord);
        if (nieuw !== app.stand.partituur) zet(nieuw, doel);
      }
    } catch (fout) {
      toonFout(fout.message);
    }
    gebeurtenis.preventDefault();
    gebeurtenis.stopImmediatePropagation();
  }, true);
}
