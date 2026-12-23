const STEMMINGEN = {
  '-2': 'B♭',
  '-3': 'A',
  '-5': 'G',
  '-7': 'F',
  '-9': 'E♭',
  '-14': 'B♭',
  '-21': 'E♭',
};

export function stemmingNaam(transpositie) {
  return STEMMINGEN[String(transpositie?.chromatisch)] ?? null;
}

export function partijTitel(partij) {
  if (!partij.naam?.trim()) return '';

  // "Trompet in Bes" noemt zijn stemming al: niet nog een keer "in B♭" erachter.
  if (/\bin\s+(bes|es|as|[a-g](♭|♯|#|b|is)?)(?=\s|$)|\s(bes|b♭|bb|e♭|eb)(?=\s|$)/i.test(partij.naam)) return partij.naam;
  const stemming = stemmingNaam(partij.instrument?.transpositie);
  return stemming ? `${partij.naam} in ${stemming}` : partij.naam;
}
