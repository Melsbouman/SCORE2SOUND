// De Web Worker van de herkenning (herken-worker.js) in Node: dezelfde bladzijden als herkenPartituur, ook een scan die gedraaid
// staat of uit twee bladzijden bestaat. De browser zelf (createImageBitmap, OffscreenCanvas) is nagemaakt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { herkenPartituur } from '../src/herkenning/keten.mjs';
import { draai } from '../src/herkenning/bladen.mjs';
import { maakBlad } from './hulp/blad.mjs';

// De worker importeert met paden van de webserver (/src/...).
registerHooks({
  resolve(naam, context, volgende) {
    return volgende(naam.startsWith('/src/') ? new URL(`..${naam}`, import.meta.url).href : naam, context);
  },
});

let foto; // het grijze beeld dat de nagemaakte browser "ontcijfert"
let luister;
let berichten = [];
globalThis.self = { addEventListener: (_, functie) => { luister = functie; } };
globalThis.postMessage = (bericht) => berichten.push(bericht);
let bronnen = []; // waar createImageBitmap van ontcijfert: het bestand (een Blob) of een al ontcijferd beeld
globalThis.createImageBitmap = async (bron, opties) => {
  bronnen.push(bron);
  return { width: opties?.resizeWidth ?? foto.breedte, height: opties?.resizeHeight ?? foto.hoogte };
};
globalThis.OffscreenCanvas = class {
  constructor(width, height) { this.width = width; this.height = height; }

  getContext() {
    return {
      drawImage: () => {},
      getImageData: () => {
        const data = new Uint8ClampedArray(foto.pixels.length * 4).fill(255);
        foto.pixels.forEach((waarde, i) => data.fill(waarde, i * 4, i * 4 + 3));
        return { data };
      },
    };
  }
};
await import('../public/js/herken-worker.js');

async function inBrowser(beeld) {
  foto = beeld;
  berichten = [];
  await luister({ data: { bytes: new Uint8Array([0x89, 0x50]).buffer, naam: 'proef.png', bladen: '' } });
  return berichten.at(-1);
}

function tweeluik(beeld) {
  const breedte = beeld.breedte * 2 + 40;
  const samen = { breedte, hoogte: beeld.hoogte, pixels: new Uint8Array(breedte * beeld.hoogte).fill(255) };
  for (let y = 0; y < beeld.hoogte; y += 1) {
    const rij = beeld.pixels.subarray(y * beeld.breedte, (y + 1) * beeld.breedte);
    samen.pixels.set(rij, y * breedte);
    samen.pixels.set(rij, y * breedte + beeld.breedte + 40);
  }
  return samen;
}

test('worker: een gedraaid tweeluik wordt in de browser net zo rechtop gezet als in Node', async () => {
  const scan = draai(tweeluik(maakBlad({ balken: 2 }).beeld), 270);
  const uit = await inBrowser(scan);
  assert.equal(uit.soort, 'klaar', uit.tekst);
  assert.deepEqual(uit.partituur.bron.bladen.map((b) => b.nummer), [1, 2]);
  assert.deepEqual(uit.partituur.bron.bladen.map((b) => b.herkomst.helft), ['links', 'rechts']);
  const maten = uit.partituur.partijen[0].maten;
  assert.deepEqual([...new Set(maten.map((maat) => maat.vak.blad))], [1, 2]);
  assert.deepEqual(uit.partituur, herkenPartituur([scan], { titel: 'proef' }).partituur);
});

test('worker: een staande scan geeft hetzelfde als Node, zonder draaien', async () => {
  const { beeld } = maakBlad({ balken: 2 });
  const uit = await inBrowser(beeld);
  assert.equal(uit.soort, 'klaar', uit.tekst);
  assert.deepEqual(uit.partituur.bron.bladen.map((b) => b.herkomst), [{ pagina: 1, draai: 0, helft: null }]);
  assert.deepEqual(uit.partituur, herkenPartituur([beeld], { titel: 'proef' }).partituur);
});

test('worker: een breed beeld wordt één keer ontcijferd en vanuit dat beeld verkleind', async () => {
  bronnen = [];
  await inBrowser({ breedte: 5200, hoogte: 40, pixels: new Uint8Array(5200 * 40).fill(255) });
  assert.equal(bronnen.length, 2);
  assert.deepEqual(bronnen.map((bron) => bron instanceof Blob), [true, false]);
});
