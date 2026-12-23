// Verovio tekent een meermaatsrust als één maat: de zoveelste getekende maat is dus niet de zoveelste maat van het stuk.
// Deze lijst geeft per getekende maat de maatIndex in het model; `groepen` zijn de partijen per getekend blad.
export function getekendeMaten(groepen) {
  return groepen.flatMap((partijen) => {
    const zichtbaar = new Set();
    for (const partij of partijen) {
      let ongeldigTot = 0; // een meermaatsrust met noten erin wordt als gewone maten geschreven (musicxml/schrijven.mjs)
      partij.maten.forEach((maat, positie) => {
        if (maat.maatrust > 1) {
          const reeks = partij.maten.slice(positie, positie + maat.maatrust);
          if (reeks.some((deel) => deel.elementen.some((element) => element.soort === 'noot'))) ongeldigTot = positie + reeks.length;
        }
        if (!maat.verborgen || positie < ongeldigTot) zichtbaar.add(positie);
      });
    }
    return [...zichtbaar].sort((a, b) => a - b);
  });
}

// De getekende maat van een maatIndex; een verborgen maat hoort bij de meermaatsrust ervoor.
export function plekVanMaat(getekend, maatIndex) {
  if (!getekend.length) return maatIndex;
  let plek = -1;
  while (plek + 1 < getekend.length && getekend[plek + 1] <= maatIndex && (plek < 0 || getekend[plek + 1] > getekend[plek])) plek += 1;
  return plek;
}
