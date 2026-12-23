// Het origineel (pdf, scan of foto) bij een herkenning in de browser. Het staat los van de projecten in een eigen winkel,
// onder het id van de herkenning (partituur.bron.herkenning), zodat de lijst met projecten klein blijft.
export const MAX_ORIGINEEL = 40 * 1024 * 1024;

export const isBrowserHerkenning = (herkenning) => typeof herkenning === 'string' && herkenning.startsWith('browser-');

export function maakOrigineelKast(winkel) {
  return {
    // false als het niet bewaard is (geen herkenning in de browser, of het bestand is te groot).
    async bewaar(herkenning, bestand) {
      if (!isBrowserHerkenning(herkenning) || !bestand || bestand.size > MAX_ORIGINEEL) return false;
      await winkel.zet(herkenning, { herkenning, bestand });
      return true;
    },
    async haal(herkenning) {
      if (!isBrowserHerkenning(herkenning)) return null;
      return (await winkel.haal(herkenning))?.bestand ?? null;
    },
    // Na het verwijderen van een project: het origineel gaat mee, tenzij een ander project dezelfde herkenning gebruikt.
    async ruimOp(herkenning, andereHerkenningen) {
      if (!isBrowserHerkenning(herkenning) || andereHerkenningen.includes(herkenning)) return false;
      return winkel.wis(herkenning);
    },
  };
}

// Verwijdert een project en, als niemand anders het meer gebruikt, het origineel ervan.
export async function verwijderMetOrigineel(opslag, kast, id) {
  const herkenning = await opslag.open(id).then((project) => project.partituur?.bron?.herkenning, () => undefined);
  await opslag.verwijder(id);
  if (!isBrowserHerkenning(herkenning)) return;
  try {
    const rest = await opslag.lijst();
    const andere = await Promise.all(rest.map(async (project) => (await opslag.open(project.id)).partituur?.bron?.herkenning));
    await kast.ruimOp(herkenning, andere);
  } catch {
    // Opruimen is bijzaak: het project zelf is al weg.
  }
}

// De naam waaronder een geïmporteerd stuk in de bibliotheek komt: de titel, anders de bestandsnaam zonder extensie.
export function importNaam(partituur, bestandsnaam) {
  const titel = String(partituur?.titel ?? '').trim();
  return titel || String(bestandsnaam ?? '').replace(/\.[^.]+$/, '').trim() || 'Naamloos stuk';
}
