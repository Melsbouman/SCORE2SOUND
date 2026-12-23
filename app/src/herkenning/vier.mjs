// Vier bladzijden op een liggend vel (2 bij 2): links en rechts twee kolommen notenbalken, en in elke kolom boven en onder een
// blok met een brede ruimte ertussen. De knip volgt uit de notenbalken, niet uit een witte strook: tussen gescande bladzijden
// liggen vaak schaduwen en randen, en soms is een lijn van links met een lijn van rechts tot een balk samengenomen.

const boven = (balk, x) => balk.lijnen[0].a + balk.lijnen[0].b * x;
const onder = (balk, x) => balk.lijnen[4].a + balk.lijnen[4].b * x;

// De brede ruimte tussen het bovenste en het onderste blok van een kolom, of null: { van, tot } in pixels.
function tussenruimte(balken, x, hoogte) {
  const rijen = balken.map((balk) => [boven(balk, x), onder(balk, x)]).sort((a, b) => a[0] - b[0]);
  if (rijen.length < 6) return null;
  const afstanden = rijen.slice(1).map((rij, i) => rij[0] - rijen[i][0]);
  const gewoon = [...afstanden].sort((a, b) => a - b)[Math.floor(afstanden.length / 2)];
  // Aan beide kanten van de ruimte minstens drie balken, en de ruimte ergens in het midden van het blad.
  let beste = null;
  for (let i = 2; i < afstanden.length - 2; i += 1) {
    const midden = (rijen[i][0] + rijen[i + 1][0]) / 2;
    if (midden < hoogte * 0.3 || midden > hoogte * 0.7) continue;
    if (afstanden[i] < Math.max(2.5 * gewoon, hoogte * 0.12)) continue;
    if (!beste || afstanden[i] > beste.afstand) beste = { afstand: afstanden[i], van: rijen[i][1], tot: rijen[i + 1][0] };
  }
  return beste;
}

// Het midden van de hoogste witte strook in de tussenruimte, anders het midden van de ruimte.
function snede(zw, { van, tot }) {
  let lengte = 0;
  let beste = 0;
  let midden = Math.round((van + tot) / 2);
  for (let y = Math.round(van); y < tot; y += 1) {
    let inkt = 0;
    for (let x = 0; x < zw.breedte; x += 1) inkt += zw.pixels[y * zw.breedte + x];
    lengte = inkt <= zw.breedte * 0.012 ? lengte + 1 : 0;
    if (lengte > beste) { beste = lengte; midden = y - Math.floor(lengte / 2); }
  }
  return midden;
}

// De kolom waar links en rechts uit elkaar gaan, of null. Er moeten balken zijn die pas voorbij het midden beginnen, en balken
// die daar al voor ophouden: een gewone bladzijde heeft die niet.
export function kolomGrens({ balken, zw }) {
  const rechtse = balken.filter((balk) => balk.links > zw.breedte * 0.48);
  if (rechtse.length < 4) return null;
  const beginRechts = Math.min(...rechtse.map((balk) => balk.links));
  const linkse = balken.filter((balk) => balk.links < zw.breedte * 0.25 && balk.rechts < beginRechts);
  if (linkse.length < 4) return null;
  return Math.round((Math.max(...linkse.map((balk) => balk.rechts)) + beginRechts) / 2);
}

// De rij waar boven en onder uit elkaar gaan in een kolom (de balken daarvan opnieuw gezocht, zonder de buurkolom), of null.
export function rijGrens({ balken, zw }) {
  if (!zw) return null;
  const ruimte = tussenruimte(balken, zw.breedte / 2, zw.hoogte);
  return ruimte && snede(zw, ruimte);
}
