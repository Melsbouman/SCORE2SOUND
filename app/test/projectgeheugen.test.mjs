import test from 'node:test';
import assert from 'node:assert/strict';
import { startProjectGeheugen } from '../public/js/projectgeheugen.js';
import { meldingTekst } from '../public/js/meldingtekst.js';
import { maakApp } from '../public/js/app.js';
import { geheugenWinkel, maakBrowserOpslag } from '../src/project/browseropslag.mjs';

const partituur = {
  partijen: [{ id: 'P1', maten: [{ nummer: '1', index: 0, maatsoort: { teller: 4, noemer: 4 }, elementen: [] }] }],
};
const scan = { soort: 'herkenning', ernst: 'waarschuwing', partij: null, maat: null, tekst: 'Kijk dit na.' };
const kast = () => {
  const kaart = new Map();
  return {
    getItem: (sleutel) => kaart.get(sleutel) ?? null,
    setItem: (sleutel, waarde) => kaart.set(sleutel, waarde),
    removeItem: (sleutel) => kaart.delete(sleutel),
  };
};
const even = () => new Promise((klaar) => setImmediate(klaar));

test('herladen op #bewerken opent het laatste project met de scanmeldingen', async () => {
  const opslag = maakBrowserOpslag(geheugenWinkel());
  const geheugen = kast();
  const eerst = maakApp();
  await startProjectGeheugen(eerst, { opslag, kast: geheugen, adres: { hash: '' } });
  eerst.zet({ partituur, meldingen: [scan], project: null });
  const project = await opslag.bewaar({ naam: 'Mars', partituur, versies: [] });
  eerst.zet({ project: { id: project.id, naam: project.naam } });
  await even();

  const herladen = maakApp();
  await startProjectGeheugen(herladen, { opslag, kast: geheugen, adres: { hash: '#bewerken' } });
  await even();
  await even();

  assert.equal(herladen.stand.project.id, project.id);
  assert.ok(herladen.stand.meldingen.some((melding) => melding.tekst === 'Kijk dit na.'));

  // Nagekeken: de scanmeldingen gaan weg en komen bij heropenen niet terug.
  herladen.zet({ meldingen: [] });
  await even();
  herladen.zet({ partituur, meldingen: [], project: { id: project.id, naam: 'Mars' } });
  await even();
  assert.deepEqual(herladen.stand.meldingen, []);
});

test('zonder #bewerken blijft de app leeg', async () => {
  const opslag = maakBrowserOpslag(geheugenWinkel());
  await opslag.bewaar({ naam: 'Mars', partituur, versies: [] });
  const app = maakApp();
  await startProjectGeheugen(app, { opslag, kast: kast(), adres: { hash: '#projecten' } });
  assert.equal(app.stand.partituur, null);
});

test('meldingen tonen ronde getallen en geen programmanaam', () => {
  assert.equal(meldingTekst('Maat 3 duurt 4,666666666666667 kwarten.'), 'Maat 3 duurt 4,67 kwarten.');
  assert.equal(meldingTekst('rust die Audiveris wegliet'), 'rust die de herkenning wegliet');
});
