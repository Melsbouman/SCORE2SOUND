// Herkenning, stappen STEMS en BEAMS (naar het voorbeeld van Audiveris): de duur van een nootkop uit zijn stok, waardestrepen,
// vlaggen en punt, in eigen code. Werkwijze:
// 1. Stok: aan de rechterkant van de kop omhoog of aan de linkerkant omlaag zoeken we de langste verticale zwarte strook
//    (op het beeld zonder notenbalklijnen). Vanaf twee lijnafstanden is het een stok.
// 2. Waardestrepen: bij het eind van de stok tellen we de dikke horizontale stroken die door de stok gaan (een strook rond de
//    stok die breder is dan een lijnafstand). Elke strook halveert de duur.
// 3. Vlaggen: zonder waardestreep kijken we of er vlak rechts tegen het eind van de stok zwart zit (de aanzet van een vlag).
//    Elke aanzet op een rij is een vlag: één voor een achtste, twee voor een zestiende. Zo werkt het voor elk lettertype
//    (Maestro tekent vlaggen anders dan Bravura).
// 4. Punt: een klein, rond, los vlekje rechts van de kop, in de tussenruimte (op een lijn: de tussenruimte erboven), maakt de
//    duur anderhalf keer zo lang.
// Duur in tikken (480 per kwartnoot): heel 1920, half 960, zwart 480 gedeeld door 2 per waardestreep of vlag. Bij een
// waardestreep geeft `balk: { links, rechts }` hoe ver de buitenste streep loopt (voor het groeperen in opbouw.mjs).
import { sjabloon } from './sjablonen.mjs';

// Een los, rond vlekje (een punt) met zijn midden in het vak (x0..x1, y-r..y+r) op het beeld zonder notenbalklijnen? Ook
// gebruikt door rusten.mjs (een punt achter een rust).
export function maakZoekPunt(kaal, ia) {
  const { breedte, hoogte, pixels } = kaal;
  const zwart = (x, y) => x >= 0 && x < breedte && y >= 0 && y < hoogte && pixels[y * breedte + x] === 1;
  return (x0, x1, y) => {
    const r = Math.round(ia * 0.3);
    for (let x = x0; x <= x1; x += 1) {
      for (let dy = -r; dy <= r; dy += 1) {
        if (!zwart(x, y + dy)) continue;
        // De vlek rond dit punt (klein houden: groter dan een punt is het iets anders).
        const gezien = new Set();
        const stapel = [[x, y + dy]];
        let l = x; let rr = x; let b = y + dy; let o = y + dy;
        while (stapel.length && gezien.size <= ia * ia) {
          const [px, py] = stapel.pop();
          const sleutel = py * breedte + px;
          if (gezien.has(sleutel) || !zwart(px, py)) continue;
          gezien.add(sleutel);
          l = Math.min(l, px); rr = Math.max(rr, px); b = Math.min(b, py); o = Math.max(o, py);
          stapel.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
        }
        const w = rr - l + 1;
        const h = o - b + 1;
        const vulling = gezien.size / (w * h);
        // Een punt tot 0,7 lijnafstand, of een dikke punt tot 0,8 die goed gevuld is, of breder dan hoog. Smalle, hoge of
        // platte, losser gevulde vlekken zijn een stuk stok, vlag, rust of boog.
        const klein = w <= ia * 0.7 && h <= ia * 0.7 && vulling >= 0.5;
        const dik = w >= ia * 0.3 && h >= w * 0.6 && (vulling >= 0.75 || (vulling >= 0.65 && w >= h));
        // Een dikke vlek met nog zo'n vlek een lijnafstand erboven of eronder is een herhaalpunt, geen verlengingspunt.
        const mx = Math.round((l + rr) / 2);
        const my = Math.round((b + o) / 2);
        const paar = () => [-1, 1].some((kant) => zwart(mx, my + kant * Math.round(ia)) && !zwart(mx, my + kant * Math.round(ia / 2)));
        if (w >= ia * 0.2 && w <= ia * 0.8 && h >= ia * 0.2 && h <= ia * 0.8 && (klein || (dik && !paar())) && Math.abs((b + o) / 2 - y) <= ia * 0.3) return true;
        // Iets dat links van het zoekvak begint hoort bij de noot zelf (de stok, de kop): de punt staat daar verder rechts.
        if (l < x0) continue;
        return false;
      }
    }
    return false;
  };
}

export function bepaalDuren(kaal, raster, schaal, koppenPerBalk) {
  const { breedte, hoogte, pixels } = kaal;
  const ia = schaal.lijnafstand;
  const zwart = (x, y) => x >= 0 && x < breedte && y >= 0 && y < hoogte && pixels[y * breedte + x] === 1;
  const kop = sjabloon('kop-zwart', ia);
  // Aanzetten van vlaggen: rijen vanaf het eind van de stok waar het zwart direct rechts naast de stok doorloopt.
  // We beginnen iets voorbij het gevonden eind van de stok: op een scan heeft de stok daar soms een gaatje, terwijl de vlag er
  // al aan vastzit. Alleen zolang het zwart direct naast de stok vanaf het eind doorloopt (een boog vlak boven de stok zit er
  // niet aan vast en is geen vlag).
  const telVlaggen = (stokX, eind, stap) => {
    let aantal = 0;
    let inVlag = false;
    let lengte = 0;
    let voorbij = 0;
    while (voorbij < Math.round(ia * 0.4) && (zwart(stokX + 1, eind + stap * (voorbij + 1)) || zwart(stokX, eind + stap * (voorbij + 1)))) voorbij += 1;
    for (let n = -voorbij; n < ia * 2.2; n += 1) {
      const y = eind - stap * n;
      const naast = zwart(stokX + 1, y) || zwart(stokX + 2, y);
      const verder = zwart(stokX + 3, y) || zwart(stokX + 4, y);
      const raak = naast && verder;
      if (raak) lengte += 1;
      if (!raak && inVlag) {
        // Een aanzet van minstens een vijfde lijnafstand telt.
        if (lengte >= ia * 0.2) aantal += 1;
        lengte = 0;
      }
      inVlag = raak;
    }
    if (inVlag && lengte >= ia * 0.2) aantal += 1;
    return Math.min(aantal, 3);
  };
  const zoekPunt = maakZoekPunt(kaal, ia);
  // De langste verticale strook in een paar kolommen, vanaf rij y in richting stap (-1 omhoog, 1 omlaag). Een stok van één
  // pixel breed wiebelt op een scan tussen twee kolommen: we volgen daarom een band van twee kolommen (x en x + 1).
  // Met `mee` schuift de band zoveel pixels met een scheve stok mee.
  const strook = (kolommen, y, stap, mee = 0, gat = 1) => {
    let beste = { x: kolommen[0], lengte: 0, eind: y };
    for (const x of kolommen) {
      let p = y;
      let leeg = 0;
      let laatste = y;
      // Hoeveel zwart er in elke kolom van de band zat: de stok is de kolom met het meeste.
      let inX = 0;
      let inX1 = 0;
      let k = x;
      // Het gat mag alleen vlak bij de kop groter zijn: verderop zou het tekst of streepjes aan elkaar knopen.
      while (p >= 0 && p < hoogte && leeg <= (Math.abs(p - y) < ia ? gat : 1)) {
        if (mee && !zwart(k, p) && !zwart(k + 1, p)) {
          if (zwart(k - 1, p) && x - k < mee) k -= 1;
          else if (zwart(k + 2, p) && k - x < mee) k += 1;
        }
        const a = zwart(k, p);
        const b = zwart(k + 1, p);
        if (a || b) { laatste = p; leeg = 0; inX += a ? 1 : 0; inX1 += b ? 1 : 0; } else leeg += 1;
        p += stap;
      }
      const lengte = Math.abs(laatste - y);
      if (lengte > beste.lengte) beste = { x: inX >= inX1 ? k : k + 1, lengte, eind: laatste };
    }
    return beste;
  };
  // Het aantal dikke horizontale stroken door de stok, in de laatste tweeënhalve lijnafstand voor het eind (bij een korte stok
  // niet tot in de eigen kop: de bovenkant van de kop is ook breed).
  const telWaardestrepen = (stokX, eind, stap, tot = ia * 2.5) => {
    let aantal = 0;
    let dikte = 0;
    let breed = false;
    let breedste = 0;
    let iets = false;
    // Een streep die aan het eind van het venster nog doorloopt, telt niet: dat is meestal de eigen kop.
    for (let n = 0; n < tot; n += 1) {
      const y = eind - stap * n;
      // Een stok die iets scheef staat ligt op sommige rijen een pixel naast zijn kolom. Daar telt alleen een brede streep.
      const x = [stokX, stokX - 1, stokX + 1].find((k) => zwart(k, y));
      let l = x ?? stokX;
      let r = l;
      while (zwart(l - 1, y) && stokX - l <= ia * 2) l -= 1;
      while (zwart(r + 1, y) && r - stokX <= ia * 2) r += 1;
      const lang = x !== undefined && (x === stokX || r - l + 1 > ia) ? r - l + 1 : 0;
      // Een streep is een stapel rijen van minstens een halve lijnafstand waarvan er een breder is dan een hele. Zo breekt een
      // wit gaatje op een scan hem niet in tweeën.
      if (lang > ia * 0.5) {
        dikte += 1;
        breedste = Math.max(breedste, lang);
        if (lang > ia) breed = true;
        continue;
      }
      // Een reepje dunner dan een vijfde lijnafstand is geen eigen streep, behalve als er niets anders is.
      if (breed) {
        iets = true;
        if (dikte >= ia * 0.2) aantal += 1;
      } else if (aantal > 0 && breedste > ia * 0.65 && dikte >= ia * 0.3) {
        // Een halve streep (de zestiende bij een gepuncteerde achtste) is korter dan een lijnafstand en telt alleen na een hele.
        aantal += 1;
      }
      dikte = 0;
      breedste = 0;
      breed = false;
    }
    return aantal || (iets ? 1 : 0);
  };

  // Hoe ver de buitenste waardestreep van een stok naar links en rechts loopt (om noten onder één streep te groeperen): op de
  // eerste rij vanaf het eind van de stok waar de strook rond de stok breder is dan een lijnafstand.
  // Een schuine streep volgen we kolom voor kolom: steeds het zwart binnen twee pixels boven of onder de vorige hoogte.
  const balkBereik = (stokX, eind, stap) => {
    let y0 = null;
    for (let n = 0; n < ia * 2.5 && y0 === null; n += 1) {
      const y = eind - stap * n;
      if (!zwart(stokX, y)) continue;
      let l = stokX;
      let r = stokX;
      while (zwart(l - 1, y) && stokX - l <= ia) l -= 1;
      while (zwart(r + 1, y) && r - stokX <= ia) r += 1;
      if (r - l + 1 > ia) y0 = y;
    }
    if (y0 === null) return null;
    const volg = (richting) => {
      let y = y0;
      let laatste = stokX;
      let leeg = 0;
      for (let x = stokX + richting; Math.abs(x - stokX) <= ia * 20; x += richting) {
        let gevonden = null;
        for (let dy = 0; dy <= 2 && gevonden === null; dy += 1) {
          if (zwart(x, y - dy)) gevonden = y - dy;
          else if (zwart(x, y + dy)) gevonden = y + dy;
        }
        if (gevonden === null) {
          leeg += 1;
          if (leeg > 1) break;
          continue;
        }
        leeg = 0;
        y = gevonden;
        laatste = x;
      }
      return laatste;
    };
    return { links: volg(-1), rechts: volg(1) };
  };

  // Of er vlak bij een kop iets staat dat een stok kan zijn: een smalle verticale streep van bijna twee lijnafstanden.
  const staatStokBij = ({ x, y }) => {
    for (let k = Math.round(x - ia * 1.3); k <= x + ia * 1.3; k += 1) {
      let [lengte, wit] = [0, 0];
      for (let r = Math.round(y - ia * 4.5); r <= y + ia * 4.5; r += 1) {
        if (zwart(k, r) || zwart(k + 1, r)) {
          lengte += 1 + wit;
          wit = 0;
          if (lengte >= ia * 1.7) return true;
        } else if ((wit += 1) > ia * 0.25) [lengte, wit] = [0, 0];
      }
    }
    return false;
  };

  const uitkomst = koppenPerBalk.map((koppen) => koppen.map((noot) => {
    const uit = { ...noot };
    const yKop = noot.y;
    if (noot.soort === 'heel') {
      uit.duur = 1920;
    } else {
      const rechtsKant = Math.round(noot.x + kop.breedte / 2);
      const linksKant = Math.round(noot.x - kop.breedte / 2);
      const marge = Math.max(3, Math.round(ia * 0.3));
      // Koppen in andere lettertypen (Maestro) zijn wat smaller of breder dan in Bravura: zoek een paar kolommen naar binnen en buiten.
      // Eén kolom extra naar buiten staat achteraan: die telt alleen als hij echt langer is (een kop die iets te ver naar binnen
      // geschat is), zodat de gewone kolommen bij gelijke lengte voorgaan.
      const kolommen = (rand, binnen) => [...Array.from({ length: marge + 3 }, (_, i) => rand + binnen * (i - 2)), rand - binnen * 3];
      const zoekStok = (mee, gat) => {
        const op = strook(kolommen(rechtsKant, -1), Math.round(yKop - kop.hoogte * 0.25), -1, mee, gat);
        const neer = strook(kolommen(linksKant, 1), Math.round(yKop + kop.hoogte * 0.25), 1, mee, gat);
        return op.lengte >= neer.lengte ? { ...op, richting: 'op', stap: -1 } : { ...neer, richting: 'neer', stap: 1 };
      };
      const stok = zoekStok(0);
      const strepenBij = (s) => telWaardestrepen(s.x, s.eind, s.stap, Math.min(ia * 2.5, Math.abs(s.eind - yKop) - ia * 0.6));
      if (stok.lengte >= ia * 2) uit.stok = { richting: stok.richting, x: stok.x, eind: stok.eind };
      if (noot.soort === 'half') {
        uit.duur = 960;
      } else {
        let delingen = 0;
        if (uit.stok) {
          delingen = strepenBij(stok);
          if (delingen > 0) uit.balk = balkBereik(stok.x, stok.eind, stok.stap);
          if (delingen === 0) delingen = telVlaggen(stok.x, stok.eind, stok.stap);
        }
        // Niets gevonden: een scheve stok kan vlak voor de waardestreep de band uit zijn gelopen. Alleen een streep telt dan;
        // een rafel aan het eind van de stok is geen vlag.
        if (delingen === 0) {
          // Zonder stok: dan mag er ook een gaatje in zitten, waar een notenbalklijn is weggehaald.
          const scheef = zoekStok(2, stok.lengte < ia * 2 ? Math.round(ia * 0.4) : 1);
          if (scheef.lengte > stok.lengte && scheef.lengte >= ia * 2) {
            delingen = strepenBij(scheef);
            if (delingen > 0) {
              uit.stok = { richting: scheef.richting, x: scheef.x, eind: scheef.eind };
              uit.balk = balkBereik(scheef.x, scheef.eind, scheef.stap);
            }
          }
        }
        uit.duur = 480 / 2 ** delingen;
        uit.delingen = delingen;
      }
    }
    // Punt rechts van de kop, in de tussenruimte.
    const puntStap = Math.abs(noot.stap) % 2 === 1 ? noot.stap : noot.stap - 1;
    const puntY = Math.round(yKop + ((puntStap - noot.stap) * ia) / 2);
    // Na de kop (en een stok omhoog aan de rechterkant) begint het zoeken.
    const x0 = Math.round(noot.x + kop.breedte / 2 + Math.max(2, ia * 0.2));
    // Bij halve noten staat de punt in sommige lettertypen verder van de kop.
    if (zoekPunt(x0, x0 + Math.round(ia * (noot.soort === 'half' ? 1.8 : 0.9)), puntY)) {
      uit.punt = true;
      uit.duur = Math.round(uit.duur * 1.5);
    }
    return uit;
  }));
  // Op geschreven bladen lijkt een hele noot op een halve. Staat er nergens bij de kop een stok, ook geen losse,
  // geen punt en geen andere kop vlak ernaast, dan is het een hele. Vallen op dit blad veel stokken weg (zwarte
  // noten zonder stok), dan zegt een ontbrekende stok niets en blijft het een halve.
  const lossen = uitkomst.flatMap((koppen) => koppen.filter((noot) => noot.soort === 'half' && !noot.stok && !noot.punt
    && !koppen.some((k) => Math.abs(k.x - noot.x) > ia * 0.6 && Math.abs(k.x - noot.x) < ia * 3) && !staatStokBij(noot)));
  const zwarte = uitkomst.flat().filter((noot) => noot.soort === 'zwart');
  if (zwarte.filter((noot) => !noot.stok).length > zwarte.length * 0.12) return uitkomst;
  for (const noot of lossen) Object.assign(noot, { soort: 'heel', duur: 1920 });
  return uitkomst;
}
