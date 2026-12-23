// Tekent één blad van een bewaard origineel: dezelfde weg als de herkenning (lezen en rechtzetten), maar zonder te herkennen.
// Krijgt { bytes, pagina, helft } en stuurt { blob } of { fout }.
import { bladenStroom, MAX_BREEDTE } from '/src/herkenning/bladen.mjs';
import { zetRechtop } from '/src/herkenning/rechtop.mjs';
import { naarGrijs } from '/src/herkenning/beeld.mjs';

async function ontcijfer(bytes, type, { foto = false } = {}) {
  let bitmap = await createImageBitmap(new Blob([bytes], { type }), { imageOrientation: foto ? 'from-image' : 'none' });
  const factor = Math.max(1, bitmap.width / MAX_BREEDTE, Math.sqrt((bitmap.width * bitmap.height) / 16e6));
  if (factor > 1) {
    bitmap = await createImageBitmap(bitmap, {
      resizeWidth: Math.floor(bitmap.width / factor), resizeHeight: Math.floor(bitmap.height / factor), resizeQuality: 'high',
    });
  }
  const doek = new OffscreenCanvas(bitmap.width, bitmap.height);
  const tekenaar = doek.getContext('2d', { willReadFrequently: true });
  tekenaar.drawImage(bitmap, 0, 0);
  const { data } = tekenaar.getImageData(0, 0, bitmap.width, bitmap.height);
  bitmap.close?.();
  return naarGrijs(data, doek.width, doek.height);
}

async function teken({ bytes, pagina, helft }) {
  for await (const grijs of bladenStroom(new Uint8Array(bytes), { bladen: String(pagina), ontcijfer })) {
    const delen = zetRechtop(grijs);
    const deel = delen.find((item) => item.herkomst.helft === helft) ?? delen[0];
    const { breedte, hoogte, pixels } = deel;
    const beeld = new ImageData(breedte, hoogte);
    for (let i = 0; i < pixels.length; i += 1) {
      beeld.data[4 * i] = beeld.data[4 * i + 1] = beeld.data[4 * i + 2] = pixels[i];
      beeld.data[4 * i + 3] = 255;
    }
    const doek = new OffscreenCanvas(breedte, hoogte);
    doek.getContext('2d').putImageData(beeld, 0, 0);
    return doek.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
  }
  throw new Error('Dit blad staat niet in het bestand.');
}

self.addEventListener('message', async ({ data }) => {
  try {
    self.postMessage({ blob: await teken(data) });
  } catch (fout) {
    self.postMessage({ fout: fout.message });
  }
});
