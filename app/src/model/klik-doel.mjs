// Welke noot of rust een klik bedoelt. Met de muis moet je hem (bijna) raken, zodat de rest van de maat
// de maat kiest; met vinger of pen blijft de ruime marge.
export function klikMarge(pointerType, grof = false) {
  if (pointerType === 'mouse') return 4;
  if (pointerType === 'touch' || pointerType === 'pen') return 14;
  return grof ? 14 : 4;
}

// kandidaten: [{ id, kader }]; het dichtstbijzijnde midden binnen de marge wint.
export function raaktElement(kandidaten, x, y, marge) {
  let beste = null;
  let besteAfstand = Infinity;
  for (const { id, kader } of kandidaten) {
    if (x < kader.left - marge || x > kader.right + marge || y < kader.top - marge || y > kader.bottom + marge) continue;
    const afstand = (x - (kader.left + kader.right) / 2) ** 2 + (y - (kader.top + kader.bottom) / 2) ** 2;
    if (afstand < besteAfstand) [beste, besteAfstand] = [id, afstand];
  }
  return beste;
}
