// Wat de browser naast het project zelf onthoudt: welk project het laatst open was, en de meldingen van de scan.
// Herladen op de editor opent dat project weer; na het heropenen staan de scanmeldingen er nog.
import { vernieuwMeldingen } from '../../src/controle/meldingen.mjs';

const LAATSTE = 'score2sound-laatste-project';
const scanSleutel = (id) => `score2sound-scanmeldingen-${id}`;
const uitScan = (meldingen) => (meldingen ?? []).filter((melding) => melding.soort === 'herkenning');

export function startProjectGeheugen(app, { opslag, kast, adres }) {
  let gewijzigd = null;

  // Een volle of geblokkeerde opslag mag het werk niet tegenhouden.
  const lees = (sleutel) => { try { return kast.getItem(sleutel); } catch { return null; } };
  const schrijf = (sleutel, waarde) => {
    try {
      if (waarde === null) kast.removeItem(sleutel);
      else kast.setItem(sleutel, waarde);
    } catch { /* dan niet onthouden */ }
  };

  function verwerk() {
    const geopend = gewijzigd.has('project') && gewijzigd.has('meldingen');
    gewijzigd = null;
    const id = app.stand.project?.id;
    if (!id) {
      if (app.stand.partituur) schrijf(LAATSTE, null);
      return;
    }
    schrijf(LAATSTE, id);
    // Openen zet project en meldingen tegelijk, met alleen de controle op maatduur: haal de scanmeldingen terug.
    if (geopend && !uitScan(app.stand.meldingen).length) {
      let bewaard = [];
      try { bewaard = JSON.parse(lees(scanSleutel(id))) ?? []; } catch { /* onleesbaar */ }
      if (bewaard.length) {
        app.zet({ meldingen: vernieuwMeldingen(bewaard, app.stand.partituur) });
        return;
      }
    }
    const scan = uitScan(app.stand.meldingen);
    schrijf(scanSleutel(id), scan.length ? JSON.stringify(scan) : null);
  }

  // app.zet meldt de sleutels na elkaar; wacht tot ze allemaal gemeld zijn.
  const noteer = (sleutel) => () => {
    if (!gewijzigd) {
      gewijzigd = new Set();
      queueMicrotask(verwerk);
    }
    gewijzigd.add(sleutel);
  };
  app.op('project', noteer('project'));
  app.op('meldingen', noteer('meldingen'));

  async function herstel() {
    if (adres.hash !== '#bewerken' || app.stand.partituur) return;
    try {
      let id = lees(LAATSTE);
      const projecten = await opslag.lijst();
      if (!projecten.some((project) => project.id === id)) id = projecten[0]?.id;
      if (!id) return;
      const project = await opslag.open(id);
      if (app.stand.partituur) return;
      app.zet({
        partituur: project.partituur,
        meldingen: vernieuwMeldingen([], project.partituur),
        project: { id: project.id, naam: project.naam },
        versies: project.versies ?? [],
      });
    } catch {
      // Zonder project blijft de editor leeg; de bibliotheek meldt zelf wat er mis is.
    }
  }

  return herstel();
}
