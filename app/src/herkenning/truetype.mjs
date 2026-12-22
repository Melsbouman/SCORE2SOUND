// Een TrueType-lettertype (of de TrueType-jas van een OpenType-lettertype) uit een pdf: de vorm van elke glyf als pad, en de
// tabellen die een tekencode bij een glyf zoeken (cmap en post). Coördinaten in eenheden van het lettertype (y omhoog).
// Een pad is een lijst opdrachten: [0, x, y] verplaatsen, [1, x, y] lijn, [2, x1, y1, x2, y2, x, y] bocht.

// De namen 0..257 van de Macintosh-volgorde, voor zover post-formaat 1 of 2 ze gebruikt.
const MAC_NAMEN = ('.notdef .null nonmarkingreturn space exclam quotedbl numbersign dollar percent ampersand quotesingle parenleft parenright '
  + 'asterisk plus comma hyphen period slash zero one two three four five six seven eight nine colon semicolon less equal greater question at '
  + 'A B C D E F G H I J K L M N O P Q R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore grave '
  + 'a b c d e f g h i j k l m n o p q r s t u v w x y z braceleft bar braceright asciitilde Adieresis Aring Ccedilla Eacute Ntilde '
  + 'Odieresis Udieresis aacute agrave acircumflex adieresis atilde aring ccedilla eacute egrave ecircumflex edieresis iacute igrave '
  + 'icircumflex idieresis ntilde oacute ograve ocircumflex odieresis otilde uacute ugrave ucircumflex udieresis dagger degree cent sterling '
  + 'section bullet paragraph germandbls registered copyright trademark acute dieresis notequal AE Oslash infinity plusminus lessequal '
  + 'greaterequal yen mu partialdiff summation product pi integral ordfeminine ordmasculine Omega ae oslash questiondown exclamdown '
  + 'logicalnot radical florin approxequal Delta guillemotleft guillemotright ellipsis nonbreakingspace Agrave Atilde Otilde OE oe endash '
  + 'emdash quotedblleft quotedblright quoteleft quoteright divide lozenge ydieresis Ydieresis fraction currency guilsinglleft '
  + 'guilsinglright fi fl daggerdbl periodcentered quotesinglbase quotedblbase perthousand Acircumflex Ecircumflex Aacute Edieresis Egrave '
  + 'Iacute Icircumflex Idieresis Igrave Oacute Ocircumflex apple Ograve Uacute Ucircumflex Ugrave dotlessi circumflex tilde macron breve '
  + 'dotaccent ring cedilla hungarumlaut ogonek caron Lslash lslash Scaron scaron Zcaron zcaron brokenbar Eth eth Yacute yacute Thorn '
  + 'thorn minus multiply onesuperior twosuperior threesuperior onehalf onequarter threequarters franc Gbreve gbreve Idotaccent Scedilla '
  + 'scedilla Cacute cacute Ccaron ccaron dcroat').split(' ');

export function tabellen(data) {
  const kijk = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const uit = new Map();
  const n = kijk.getUint16(4);
  for (let i = 0; i < n; i += 1) {
    const p = 12 + 16 * i;
    const naam = String.fromCharCode(...data.subarray(p, p + 4));
    const begin = kijk.getUint32(p + 8);
    const lengte = kijk.getUint32(p + 12);
    if (begin < data.length) uit.set(naam, data.subarray(begin, Math.min(data.length, begin + lengte)));
  }
  return uit;
}

const kijkOp = (deel) => new DataView(deel.buffer, deel.byteOffset, deel.byteLength);

// Eén cmap-subtabel als functie van code naar glyfnummer (0 is: niet gevonden).
function leesCmap(k, p) {
  const formaat = k.getUint16(p);
  if (formaat === 0) return (code) => (code < 256 ? k.getUint8(p + 6 + code) : 0);
  if (formaat === 6) {
    const eerste = k.getUint16(p + 6);
    const n = k.getUint16(p + 8);
    return (code) => (code >= eerste && code < eerste + n ? k.getUint16(p + 10 + 2 * (code - eerste)) : 0);
  }
  if (formaat === 4) {
    const n = k.getUint16(p + 6) / 2;
    return (code) => {
      for (let i = 0; i < n; i += 1) {
        const eind = k.getUint16(p + 14 + 2 * i);
        if (code > eind) continue;
        const begin = k.getUint16(p + 16 + 2 * n + 2 * i);
        if (code < begin) return 0;
        const delta = k.getUint16(p + 16 + 4 * n + 2 * i);
        const bereikPlek = p + 16 + 6 * n + 2 * i;
        const bereik = k.getUint16(bereikPlek);
        if (!bereik) return (code + delta) & 0xffff;
        const glyf = k.getUint16(bereikPlek + bereik + 2 * (code - begin));
        return glyf ? (glyf + delta) & 0xffff : 0;
      }
      return 0;
    };
  }
  if (formaat === 12) {
    const n = k.getUint32(p + 12);
    return (code) => {
      for (let i = 0; i < n; i += 1) {
        const g = p + 16 + 12 * i;
        if (code >= k.getUint32(g) && code <= k.getUint32(g + 4)) return k.getUint32(g + 8) + code - k.getUint32(g);
      }
      return 0;
    };
  }
  return null;
}

// De contour van een eenvoudige glyf (punten op en naast de lijn, kwadratische bochten) als pad.
function contour(punten, uit) {
  const n = punten.length;
  if (n < 2) return;
  const midden = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, op: true });
  let start = punten.findIndex((p) => p.op);
  const rij = start >= 0 ? [...punten.slice(start), ...punten.slice(0, start)] : [midden(punten[0], punten[n - 1]), ...punten];
  start = rij[0];
  uit.push([0, start.x, start.y]);
  let nu = start;
  let stuur = null;
  const bocht = (s, naar) => {
    uit.push([2, nu.x + (2 / 3) * (s.x - nu.x), nu.y + (2 / 3) * (s.y - nu.y), naar.x + (2 / 3) * (s.x - naar.x), naar.y + (2 / 3) * (s.y - naar.y), naar.x, naar.y]);
    nu = naar;
  };
  for (let i = 1; i <= rij.length; i += 1) {
    const p = i < rij.length ? rij[i] : start;
    if (p.op) {
      if (stuur) bocht(stuur, p);
      else { uit.push([1, p.x, p.y]); nu = p; }
      stuur = null;
    } else {
      if (stuur) bocht(stuur, midden(stuur, p));
      stuur = p;
    }
  }
  if (stuur) bocht(stuur, start);
}

export function leesTrueType(data) {
  const tabel = tabellen(data);
  const kop = tabel.get('head') && kijkOp(tabel.get('head'));
  const eenheden = kop?.getUint16(18) || 1000;
  const lang = kop ? kop.getInt16(50) === 1 : false;
  const loca = tabel.get('loca') && kijkOp(tabel.get('loca'));
  const glyf = tabel.get('glyf');
  const aantal = tabel.get('maxp') ? kijkOp(tabel.get('maxp')).getUint16(4) : 0;

  const bereik = (gid) => {
    if (!loca || !glyf || gid < 0) return null;
    const plek = (i) => (lang ? (4 * i + 4 <= loca.byteLength ? loca.getUint32(4 * i) : null) : (2 * i + 2 <= loca.byteLength ? loca.getUint16(2 * i) * 2 : null));
    const begin = plek(gid);
    const eind = plek(gid + 1);
    return begin != null && eind != null && eind > begin && eind <= glyf.length ? glyf.subarray(begin, eind) : null;
  };

  const pad = (gid, diepte = 0) => {
    const deel = bereik(gid);
    const uit = [];
    if (!deel || diepte > 5) return uit;
    const k = kijkOp(deel);
    const contouren = k.getInt16(0);
    let p = 10;
    if (contouren < 0) {
      // Samengesteld: andere glyfen met een verschuiving en eventueel een matrix.
      let vlaggen;
      do {
        vlaggen = k.getUint16(p);
        const kind = k.getUint16(p + 2);
        p += 4;
        let dx;
        let dy;
        if (vlaggen & 1) { dx = k.getInt16(p); dy = k.getInt16(p + 2); p += 4; } else { dx = k.getInt8(p); dy = k.getInt8(p + 1); p += 2; }
        if (!(vlaggen & 2)) { dx = 0; dy = 0; }
        const vast = () => { const v = k.getInt16(p) / 16384; p += 2; return v; };
        let [a, b, c, d] = [1, 0, 0, 1];
        if (vlaggen & 8) { a = vast(); d = a; } else if (vlaggen & 64) { a = vast(); d = vast(); } else if (vlaggen & 128) { a = vast(); b = vast(); c = vast(); d = vast(); }
        for (const op of pad(kind, diepte + 1)) {
          const nieuw = [op[0]];
          for (let i = 1; i < op.length; i += 2) nieuw.push(a * op[i] + c * op[i + 1] + dx, b * op[i] + d * op[i + 1] + dy);
          uit.push(nieuw);
        }
      } while (vlaggen & 32);
      return uit;
    }
    const einden = [];
    for (let i = 0; i < contouren; i += 1) { einden.push(k.getUint16(p)); p += 2; }
    if (!einden.length) return uit;
    const n = einden.at(-1) + 1;
    p += 2 + k.getUint16(p);
    const vlaggen = [];
    while (vlaggen.length < n) {
      const v = k.getUint8(p);
      p += 1;
      vlaggen.push(v);
      if (v & 8) { let keer = k.getUint8(p); p += 1; while (keer > 0) { vlaggen.push(v); keer -= 1; } }
    }
    const lees = (kort, zelfde) => {
      let waarde = 0;
      return vlaggen.slice(0, n).map((v) => {
        if (v & kort) { const d = k.getUint8(p); p += 1; waarde += v & zelfde ? d : -d; } else if (!(v & zelfde)) { waarde += k.getInt16(p); p += 2; }
        return waarde;
      });
    };
    const xs = lees(2, 16);
    const ys = lees(4, 32);
    let begin = 0;
    for (const eind of einden) {
      const punten = [];
      for (let i = begin; i <= eind && i < n; i += 1) punten.push({ x: xs[i], y: ys[i], op: Boolean(vlaggen[i] & 1) });
      contour(punten, uit);
      begin = eind + 1;
    }
    return uit;
  };

  // De cmap-tabellen, per "platform,codering".
  const cmaps = new Map();
  const cmap = tabel.get('cmap');
  if (cmap) {
    const k = kijkOp(cmap);
    for (let i = 0; i < k.getUint16(2); i += 1) {
      const sleutel = `${k.getUint16(4 + 8 * i)},${k.getUint16(6 + 8 * i)}`;
      const zoek = leesCmap(k, k.getUint32(8 + 8 * i));
      if (zoek) cmaps.set(sleutel, (code) => { try { return zoek(code); } catch { return 0; } });
    }
  }

  let namen = null;
  const gidVanNaam = (naam) => {
    if (!namen) {
      namen = new Map();
      const post = tabel.get('post');
      if (post && post.length >= 32) {
        const k = kijkOp(post);
        const versie = k.getUint32(0);
        if (versie === 0x00010000) MAC_NAMEN.forEach((n, i) => namen.set(n, i));
        else if (versie === 0x00020000 && post.length >= 34) {
          const n = k.getUint16(32);
          const extra = [];
          for (let p = 34 + 2 * n; p < post.length; p += post[p] + 1) extra.push(String.fromCharCode(...post.subarray(p + 1, p + 1 + post[p])));
          for (let i = 0; i < n && 36 + 2 * i <= post.length; i += 1) {
            const index = k.getUint16(34 + 2 * i);
            const tekst = index < 258 ? MAC_NAMEN[index] : extra[index - 258];
            if (tekst && !namen.has(tekst)) namen.set(tekst, i);
          }
        }
      }
    }
    return namen.get(naam) ?? 0;
  };

  return { eenheden, aantal, pad, cmaps, gidVanNaam };
}
