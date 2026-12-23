// Bewaart een gewijzigd project kort na de laatste wijziging, en meteen als je de pagina verlaat.
export function startAutobewaren(app, { bewaar, pagina, wachttijd = 2000, opnieuwNa = 120000 }) {
  let id = app.stand.project?.id ?? null;
  let bewaard = id && app.stand.partituur ? JSON.stringify(app.stand.partituur) : null;
  let wekker = null;

  function wacht(duur) {
    clearTimeout(wekker);
    wekker = setTimeout(nu, duur);
  }

  async function nu() {
    clearTimeout(wekker);
    const project = app.stand.project;
    if (!project?.id || !app.stand.partituur) return;
    const stand = JSON.stringify(app.stand.partituur);
    if (stand === bewaard) return;
    const vorige = bewaard;
    bewaard = stand;
    try {
      await bewaar(project.naam);
    } catch {
      bewaard = vorige;
      wacht(opnieuwNa);
    }
  }

  function noteer() {
    const huidig = app.stand.project?.id ?? null;
    if (huidig !== id) {
      // Een ander project is net geopend of voor het eerst bewaard: dat staat al in de opslag.
      id = huidig;
      bewaard = app.stand.partituur ? JSON.stringify(app.stand.partituur) : null;
      return;
    }
    if (id) wacht(wachttijd);
  }

  app.op('partituur', noteer);
  app.op('project', noteer);
  pagina?.addEventListener('visibilitychange', () => {
    if (pagina.visibilityState === 'hidden') nu();
  });
}
