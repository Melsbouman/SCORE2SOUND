// Herkenning, stap SYSTEMS (naar het voorbeeld van Audiveris): welke notenbalken klinken tegelijk? In eigen code.
// Balken van één systeem zijn aan de linkerkant verbonden door een doorgaande verticale lijn. Alleen die lijn telt:
// maatstrepen op dezelfde x komen ook bij losse partijen onder elkaar voor, en die mogen nooit samengevoegd worden.

// Loopt er vanaf kolom `begin` zwart van rij `van` tot rij `tot`? De lijn mag per rij een pixel opschuiven (een scheve
// scan), in totaal niet meer dan `speling`, en mag kleine gaatjes (`gat` rijen) hebben.
function lijnVanaf({ breedte, pixels }, begin, van, tot, speling, gat) {
  let x = begin;
  let leeg = 0;
  for (let y = van; y <= tot; y += 1) {
    const volgende = [x, x - 1, x + 1].find((k) => k >= 0 && k < breedte && Math.abs(k - begin) <= speling && pixels[y * breedte + k] === 1);
    if (volgende === undefined) {
      leeg += 1;
      if (leeg > gat) return false;
    } else {
      x = volgende;
      leeg = 0;
    }
  }
  return true;
}

// Beginnen de lijnen van de balk bij kolom `x`? Vlak rechts ervan staan dan minstens vier van de vijf lijnen. Zo valt een
// lijn in de marge (de rand van het papier, een potloodstreep) af.
function balkBegint({ breedte, hoogte, pixels }, balk, x, ia) {
  const zwartBij = (lijn, k) => [-2, -1, 0, 1, 2].some((d) => {
    const rij = Math.round(lijn.a + lijn.b * k) + d;
    return rij >= 0 && rij < hoogte && pixels[rij * breedte + k] === 1;
  });
  return [0.6, 1.2].every((ver) => {
    const k = Math.round(x + ia * ver);
    return k < breedte && balk.lijnen.filter((lijn) => zwartBij(lijn, k)).length >= 4;
  });
}

// De verticale lijnen die tussen kolom `van` en `tot` van de onderste lijn van de ene balk tot de bovenste lijn van de
// volgende doorlopen: per lijn (aaneengesloten kolommen) true. Een brede zwarte baan is geen lijn maar de rand van de scan
// of de schaduw van een vouw.
function doorlopend(zw, boven, onder, van, tot, ia, extra = () => true) {
  const y = (lijn, x) => Math.round(lijn.a + lijn.b * x);
  const speling = Math.max(3, Math.round(ia * 0.6));
  const gat = Math.max(2, Math.round(ia * 0.2));
  let breed = 0;
  for (let x = Math.max(0, van); x <= Math.min(zw.breedte, tot + 1); x += 1) {
    const begin = y(boven.lijnen[4], x);
    const eind = y(onder.lijnen[0], x);
    const lijn = x <= tot && x < zw.breedte && begin >= 0 && eind < zw.hoogte && eind > begin
      && extra(x) && lijnVanaf(zw, x, begin, eind, speling, gat);
    if (lijn) breed += 1;
    else {
      if (breed && breed <= ia * 2) return true;
      breed = 0;
    }
  }
  return false;
}

// De lijn aan het begin van een systeem. Het begin van de balk wordt vaak pas na de sleutel gezien: links ruimer zoeken.
function beginlijn(zw, boven, onder, ia) {
  const van = Math.round(Math.min(boven.links, onder.links) - ia * 5);
  const tot = Math.round(Math.max(boven.links, onder.links) + ia);
  return doorlopend(zw, boven, onder, van, tot, ia, (x) => balkBegint(zw, boven, x, ia) && balkBegint(zw, onder, x, ia));
}

// Het aantal maatstrepen van de bovenste balk dat doorloopt tot in de onderste.
function doorgetrokkenStrepen(zw, boven, onder, strepen, ia) {
  return strepen.filter((s) => doorlopend(zw, boven, onder, Math.round(s.links - ia * 0.5), Math.round(s.rechts + ia * 0.5), ia)).length;
}

// De systemen van een blad als groepen balknummers van boven naar beneden: [[0, 1], [2], ...]. `maten` zoals maten.mjs ze
// geeft. Twee balken horen bij elkaar als de lijn aan het begin ze verbindt, of als minstens twee maatstrepen doorlopen.
export function vindSystemen(zw, raster, schaal, maten = []) {
  const balken = raster?.balken ?? [];
  const ia = schaal?.lijnafstand;
  const systemen = [];
  balken.forEach((balk, b) => {
    const vorige = balken[b - 1];
    const samen = b && ia && (beginlijn(zw, vorige, balk, ia)
      || doorgetrokkenStrepen(zw, vorige, balk, maten[b - 1]?.strepen ?? [], ia) >= 2);
    if (samen) systemen.at(-1).push(b);
    else systemen.push([b]);
  });
  return systemen;
}
