import { leesId } from '../model/corrigeren.mjs';
import { tempoLijst } from '../model/tempo.mjs';
import { maakTijdlijn } from './schrijven.mjs';

// Hoeveel seconden na het begin van zijn maat een noot klinkt (tempo van de maat, fermates meegeteld).
export function nootSeconden(partituur, id) {
  const plaats = leesId(id);
  const maat = partituur?.partijen.find((partij) => partij.id === plaats?.partijId)?.maten[plaats.maatIndex];
  const element = maat?.elementen[plaats.elementIndex];
  if (!element || !(element.start > 0)) return 0;
  const tijdlijn = maakTijdlijn(partituur);
  const begin = tijdlijn.basisBeginnen[plaats.maatIndex];
  const tikken = tijdlijn.verplaats(begin + element.start) - tijdlijn.verplaats(begin);
  const bpm = tempoLijst(partituur).findLast((punt) => punt.maat <= plaats.maatIndex)?.bpm ?? 120;
  return (tikken / 480) * (60 / bpm);
}
