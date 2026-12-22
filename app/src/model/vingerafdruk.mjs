// Korte beschrijving van wat er in een maat klinkt. Daarmee zie je of een maat sinds een eerder moment is veranderd.
export function vingerafdruk(maat) {
  return (maat.elementen ?? [])
    .filter((e) => e.soort === 'noot' || e.soort === 'rust')
    .map((e) => `${e.soort[0]}${e.start}+${e.duur}${e.toonhoogte ? `${e.toonhoogte.stap}${e.toonhoogte.alter}/${e.toonhoogte.octaaf}` : ''}`)
    .join(' ');
}
