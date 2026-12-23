export function start(app) {
  const kop = document.querySelector('.kop');
  if (!kop) return;

  const openen = document.createElement('button');
  openen.type = 'button';
  openen.className = 'knop sneltoetsen__open';
  openen.textContent = 'Sneltoetsen';
  openen.setAttribute('aria-haspopup', 'dialog');
  kop.append(openen);

  const achtergrond = document.createElement('div');
  achtergrond.className = 'sneltoetsen__achtergrond';
  const venster = document.createElement('section');
  venster.className = 'sneltoetsen';
  venster.setAttribute('role', 'dialog');
  venster.setAttribute('aria-modal', 'true');
  venster.setAttribute('aria-labelledby', 'sneltoetsen-titel');
  venster.tabIndex = -1; // klikken in het venster houdt de focus erin

  const titel = document.createElement('h2');
  titel.id = 'sneltoetsen-titel';
  titel.textContent = 'Sneltoetsen';

  function maakGroep(naam, sneltoetsen) {
    const groep = document.createElement('section');
    groep.className = 'sneltoetsen__groep';
    const kop = document.createElement('h3');
    kop.textContent = naam;
    const groepslijst = document.createElement('ul');
    for (const [toets, omschrijving] of sneltoetsen) {
      const item = document.createElement('li');
      const kbd = document.createElement('kbd');
      kbd.textContent = toets;
      item.append(kbd, `: ${omschrijving}`);
      groepslijst.append(item);
    }
    groep.append(kop, groepslijst);
    return groep;
  }

  const notenSchrijven = maakGroep('Noten schrijven', [
    ['N', 'Open of sluit Noten invoeren voor de gekozen maat.'],
    ['A tot en met G', 'Voer een noot in.'],
    ['Shift + A tot en met G', 'Voeg een noot toe aan een akkoord.'],
    ['1 tot en met 5', 'Kies zestiende, achtste, kwart, half of heel; op een gekozen noot net zo.'],
    ['T', 'Maak van de laatste noot een triool en vul de tweede en derde in.'],
    ['Ctrl + 1 tot en met 6', 'Zet pp, p, mp, mf, f of ff bij de laatst geschreven noot.'],
    ['↑ / ↓', 'Met één partij: de laatste noot een halve toon hoger of lager. Met meer partijen: naar de partij erboven of eronder.'],
    ['Ctrl + ↑ / ↓', 'Verplaats het invoeroctaaf omhoog of omlaag.'],
    ['.', 'Maak de duur van de volgende noot gepunteerd.'],
    ['+ of # / - / =', 'Kruis, mol of herstellingsteken voor de volgende noot (ook op een gekozen noot).'],
    ['Spatie of R', 'Voer een rust in.'],
    ['S', 'Zet of wis staccato op de laatst ingevoerde noot.'],
    ['P', 'Speel af vanaf de maat van de invoercursor of stop het afspelen.'],
    ['Backspace of Delete', 'Haal de laatst ingevoerde noot of rust weg.'],
    ['Ctrl + Z / Ctrl + Y / Ctrl + Shift + Z', 'Ongedaan maken of opnieuw, over de hele geschiedenis.'],
    ['Esc', 'Sluit Noten invoeren.'],
  ]);
  const maten = maakGroep('Maten', [
    ['Ctrl + C', 'Kopieer de gekozen maten.'],
    ['Ctrl + X', 'Knip de gekozen maten.'],
    ['Ctrl + V', 'Plak de gekozen maten.'],
  ]);
  const lijst = document.createElement('ul');
  for (const [toets, omschrijving] of [
    ['Shift + ↑ / ↓', 'Verschuif de geselecteerde noot een octaaf omhoog of omlaag.'],
    ['← / →', 'Ga naar de vorige of volgende noot.'],
    ['Shift + klik', 'Voeg een noot toe aan de keuze of haal hem eruit.'],
    ['Enter', 'Keur de geselecteerde noot goed.'],
    ['A tot en met G', 'Voer een noot in of vervang de gekozen noot door die toon.'],
    ['↑ / ↓', 'Een halve toon hoger of lager (Shift: een octaaf).'],
    ['S / Shift + A / Shift + F', 'Staccato, accent en fermate op de gekozen noot.'],
    ['L', 'Legatoboog over de gekozen noten, of naar de volgende noot.'],
    ['~', 'Overbinding naar de volgende noot van dezelfde toonhoogte.'],
    ['R', 'Maak de gekozen noot een rust.'],
    ['Ctrl + A', 'Kies alle maten van het stuk.'],
    ['Alt + ← / →', 'Verplaats de gekozen noot naar de vorige of volgende rust van dezelfde duur.'],
    ['Shift + S', 'Deel de gekozen noot of rust in twee gelijke helften.'],
    ['Delete', 'Maak de gekozen noot een rust, of maak de gekozen maten leeg.'],
    ['Twee vingers knijpen', 'Zoom het muziekstuk in of uit op een aanraakscherm.'],
    ['Shift + klik', 'Kies een reeks maten.'],
    ['Ctrl + scrollen', 'Zoom het muziekstuk in of uit.'],
    ['Ctrl + + / Ctrl + − / Ctrl + 0', 'Zoom het muziekstuk in, uit of terug naar 80 procent.'],
    ['Escape', 'Hef de gekozen noten of maat op.'],
    ['Alt + 1 tot 6', 'Kies een tabblad van het lint.'],
  ]) {
    const item = document.createElement('li');
    const kbd = document.createElement('kbd');
    kbd.textContent = toets;
    item.append(kbd, `: ${omschrijving}`);
    lijst.append(item);
  }
  const sluiten = document.createElement('button');
  sluiten.type = 'button';
  sluiten.className = 'knop';
  sluiten.textContent = 'Sluiten';
  venster.append(titel, notenSchrijven, maten, lijst, sluiten);
  achtergrond.append(venster);

  function sluit() {
    achtergrond.remove();
    openen.focus();
  }

  function open() {
    if (achtergrond.isConnected) return;
    document.body.append(achtergrond);
    sluiten.focus();
  }

  // Toetsen in het open venster mogen de muziek erachter niet wijzigen.
  achtergrond.addEventListener('keydown', (gebeurtenis) => {
    gebeurtenis.stopPropagation();
    if (gebeurtenis.key === 'Escape') {
      gebeurtenis.preventDefault();
      sluit();
    }
  });
  openen.addEventListener('click', open);
  sluiten.addEventListener('click', sluit);
  achtergrond.addEventListener('click', (gebeurtenis) => {
    if (gebeurtenis.target === achtergrond) sluit();
  });
  document.addEventListener('keydown', (gebeurtenis) => {
    if (gebeurtenis.key === 'Escape' && achtergrond.isConnected) {
      gebeurtenis.preventDefault();
      sluit();
      return;
    }

    const doel = gebeurtenis.target;
    if (
      gebeurtenis.key !== '?'
      || gebeurtenis.repeat
      || achtergrond.isConnected
      || doel.matches('input, select, textarea, [contenteditable]')
      || doel.isContentEditable
    ) return;
    gebeurtenis.preventDefault();
    open();
  });
}
