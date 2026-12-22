// Is een blad met de hand geschreven? Zulke koppen lijken maar half op de gedrukte sjablonen: de herkenning vindt dan bijna geen
// noten, maar wel veel vlekken die net niet genoeg op een nootkop lijken. Alleen een melding; aan de uitkomst verandert niets.
import { zwartWit, verkleinMet } from './beeld.mjs';
import { verwijderLijnen } from './vormen.mjs';
import { zoekNootkoppen } from './koppen.mjs';

export const HANDSCHRIFT_TEKST = 'lijkt met de hand geschreven. Dat leest de app nog niet goed.';

// Gemeten op de testset: het handgeschreven stuk heeft 1,3 en 0,3 noten per notenbalk, 65 en 37 vlekken per balk en 0,5% en 0,6%
// daarvan lijkt echt op een kop. De gedrukte bladen hebben er minstens 9 noten per balk en 14% of meer.
const MAX_NOTEN_PER_BALK = 4;
const MIN_VLEKKEN_PER_BALK = 10;
const MAX_DEEL_DUIDELIJK = 0.05;
const VLEK = 0.4; // vanaf deze score telt een vlek mee
const DUIDELIJK = 0.78; // de drempel waarboven koppen.mjs een kop aanneemt

export function isHandschrift({ balken, scores }) {
  if (!balken || scores.length / balken < MIN_VLEKKEN_PER_BALK) return false;
  return scores.filter((score) => score >= DUIDELIJK).length / scores.length < MAX_DEEL_DUIDELIJK;
}

// `beeld` is de grijze bladzijde en `pagina` de uitkomst van herkenPagina daarvan. Alleen een bijna leeg gelezen blad wordt
// opnieuw bekeken, zodat een gewoon blad geen extra tijd kost.
export function lijktHandschrift(beeld, pagina) {
  const balken = pagina.raster?.balken?.length ?? 0;
  if (!balken || pagina.noten.flat().length / balken >= MAX_NOTEN_PER_BALK) return false;
  const grijs = pagina.breedte === beeld.breedte ? beeld : verkleinMet(beeld, beeld.breedte / pagina.breedte);
  const zw = zwartWit(grijs);
  const kaal = verwijderLijnen(zw, pagina.raster, pagina.schaal);
  const vlekken = zoekNootkoppen(kaal, pagina.raster, pagina.schaal, { balkkoppen: pagina.balkkoppen, zw, drempel: VLEK }).flat();
  return isHandschrift({ balken, scores: vlekken.map((vlek) => vlek.score) });
}
