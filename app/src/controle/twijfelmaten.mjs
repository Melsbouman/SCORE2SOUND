// Welke maten van een gescande partituur waarschijnlijk niet kloppen. Alles wat hiervoor nodig is staat in de partituur zelf, zodat
// de uitkomst na opnieuw openen dezelfde is. Een maat telt als:
// - de duur niet bij de maatsoort past;
// - er een onzekere rust in staat (een leeg of half gelezen stuk dat met een rust is gevuld);
// - er een onzekere noot in staat;
// - de scan er een melding bij had (maat.nakijken) en de maat sindsdien niet is veranderd.
// Heeft de gebruiker de maat goedgekeurd (maat.goedgekeurd) en is hij daarna niet veranderd, dan telt hij niet.
import { controleerMaatduur } from './maatduur.mjs';
import { isConcept } from '../model/concept.mjs';
import { vingerafdruk } from '../model/vingerafdruk.mjs';

export function redenTekst(reden) {
  if (reden === 'maatduur') return 'de duur past niet bij de maatsoort';
  if (reden === 'rust') return 'een stuk is niet goed gelezen en met een rust gevuld';
  if (reden === 'noot') return 'een noot is onzeker gelezen';
  return 'de scan twijfelde hier';
}

// Geeft [{ maat, nummer, partijen: [partijId], reden }], op volgorde van de maten.
export function twijfelmaten(partituur) {
  if (!isConcept(partituur)) return [];
  const teKort = new Set(controleerMaatduur(partituur).map((m) => `${m.partij}/${m.maat}`));
  const perMaat = new Map();

  for (const partij of partituur.partijen) {
    for (const maat of partij.maten) {
      if (maat.verborgen) continue;
      let reden = null;
      if (teKort.has(`${partij.id}/${maat.index}`)) reden = 'maatduur';
      else if (maat.elementen.some((e) => e.soort === 'rust' && e.zekerheid < 0.8)) reden = 'rust';
      else if (maat.nakijken !== undefined && maat.nakijken === vingerafdruk(maat)) reden = 'scan';
      else if (maat.elementen.some((e) => e.soort === 'noot' && e.zekerheid < 0.8)) reden = 'noot';
      if (!reden || maat.goedgekeurd === vingerafdruk(maat)) continue;
      const item = perMaat.get(maat.index) ?? { maat: maat.index, nummer: maat.nummer, partijen: [], reden };
      item.partijen.push(partij.id);
      perMaat.set(maat.index, item);
    }
  }
  return [...perMaat.values()].sort((a, b) => a.maat - b.maat);
}
