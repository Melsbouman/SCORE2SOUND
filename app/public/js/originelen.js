// De originelen in de browser: bewaren (IndexedDB) en een blad ervan tekenen (in een eigen draad).
import { maakOrigineelKast } from '/src/project/originelen.mjs';
import { indexedDbWinkel } from '/src/project/browseropslag.mjs';

export const originelen = maakOrigineelKast(indexedDbWinkel({ database: 'score2sound-originelen', tabel: 'originelen' }));

// Het blad zoals de herkenning het zag (zelfde draaiing en helft), als JPEG. Dan kloppen de plekken van de noten erop.
export async function tekenOrigineelBlad(bestand, blad) {
  const bytes = await bestand.arrayBuffer();
  return new Promise((klaar, mislukt) => {
    const werker = new Worker('/js/origineel-worker.js', { type: 'module' });
    const stop = () => werker.terminate();
    werker.addEventListener('error', () => { stop(); mislukt(new Error('Het blad kon niet getekend worden.')); });
    werker.addEventListener('message', ({ data }) => {
      stop();
      if (data.blob) klaar(data.blob);
      else mislukt(new Error(data.fout));
    });
    const herkomst = blad.herkomst ?? { pagina: blad.nummer, helft: null };
    werker.postMessage({ bytes, pagina: herkomst.pagina, helft: herkomst.helft }, [bytes]);
  });
}
