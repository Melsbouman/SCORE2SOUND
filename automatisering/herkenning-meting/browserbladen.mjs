// Haalt de bladzijden uit een pdf zoals de herkenning in de browser ze ziet (grijzeBladen uit bladen.mjs, op de eigen resolutie
// van de scan) en schrijft ze als PGM, zodat de andere meetscripts op precies die bladen meten. JPEG-beelden ontcijfert de
// browser zelf; hier doet jpeg-grijs.py dat (Pillow), met dezelfde verkleining tot hooguit 2600 pixels breed.
// Gebruik: node automatisering/herkenning-meting/browserbladen.mjs <pdf> <uit-voorvoegsel>
// Maakt <uit-voorvoegsel>1.pgm, <uit-voorvoegsel>2.pgm, ... Zet de uitvoer buiten het repo (partituren van anderen).
import { readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { grijzeBladen } from '../../app/src/herkenning/bladen.mjs';

// Eén Python-proces voor alle beelden, over zijn in- en uitvoer (geen tussenbestanden).
const proces = spawn('python', ['-I', fileURLToPath(new URL('./jpeg-grijs.py', import.meta.url))], { stdio: ['pipe', 'pipe', 'inherit'] });
const stukken = proces.stdout[Symbol.asyncIterator]();
let rest = Buffer.alloc(0);

async function meer() {
  const { value, done } = await stukken.next();
  if (done) throw new Error('jpeg-grijs.py stopte');
  rest = Buffer.concat([rest, value]);
}

async function ontcijfer(bytes) {
  const lengte = Buffer.alloc(4);
  lengte.writeUInt32BE(bytes.length);
  proces.stdin.write(lengte);
  proces.stdin.write(bytes);
  while (!rest.includes(10)) await meer();
  const regel = rest.subarray(0, rest.indexOf(10)).toString();
  rest = rest.subarray(rest.indexOf(10) + 1);
  if (regel.startsWith('fout')) throw new Error(regel);
  const [breedte, hoogte] = regel.split(' ').map(Number);
  while (rest.length < breedte * hoogte) await meer();
  const pixels = new Uint8Array(rest.subarray(0, breedte * hoogte));
  rest = rest.subarray(breedte * hoogte);
  return { breedte, hoogte, pixels };
}

const [pdf, voorvoegsel] = process.argv.slice(2);
const bladen = await grijzeBladen(new Uint8Array(await readFile(pdf)), { ontcijfer });
proces.stdin.end();
proces.stdin.end();
for (const [i, blad] of bladen.entries()) {
  const kop = Buffer.from(`P5
${blad.breedte} ${blad.hoogte}
255
`, 'latin1');
  await writeFile(`${voorvoegsel}${i + 1}.pgm`, Buffer.concat([kop, Buffer.from(blad.pixels)]));
  console.log(`${voorvoegsel}${i + 1}.pgm ${blad.breedte}x${blad.hoogte}`);
}
