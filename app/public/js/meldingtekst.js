// Maakt de tekst van een melding leesbaar: ronde getallen en geen namen van programma's.
export function meldingTekst(tekst) {
  return String(tekst)
    .replace(/(\d+)[.,](\d{3,})/g, (_, heel, deel) => String(Math.round(Number(`${heel}.${deel}`) * 100) / 100).replace('.', ','))
    .replace(/\bAudiveris\b/g, 'de herkenning');
}
