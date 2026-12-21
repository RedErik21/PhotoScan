// File illeggibili e mancanti: pagina dedicata per vedere gli errori di analisi (/api/index/errors)
// e i file danneggiati/mancanti nel catalogo (/api/library/broken), riprovarli o pulire il catalogo.
import { h, icon } from '../ui/el.js';
import { api } from '../api.js';
import { confirmDialog } from '../ui/dialog.js';
import { showSnackbar } from '../ui/snackbar.js';
import { formatNumber, plural } from '../ui/format.js';
import { skeletonCard } from '../ui/skeleton.js';
import { emptyState } from '../ui/empty-state.js';

function friendlyReason(err) {
  const t = String(err || '');
  if (/truncated|cannot identify|corrupt|broken|decodif/i.test(t)) return 'File danneggiato o incompleto';
  if (/permission|denied|access/i.test(t)) return 'Permessi insufficienti per leggere il file';
  if (/no such file|not found|cannot find/i.test(t)) return 'File non più trovato sul disco';
  if (/ffmpeg|ffprobe|codec/i.test(t)) return 'Formato video non supportato o danneggiato';
  return t || 'Errore di lettura';
}

export async function mount(root, ctx) {
  let alive = true;
  let errors = null;
  let broken = null;
  let busy = false;

  const host = h('div', { class: 'view', style: { maxWidth: '1080px', marginInline: 'auto' } });
  root.replaceChildren(host);

  async function loadAll() {
    const [eRes, bRes] = await Promise.allSettled([
      api.get('/index/errors', { limit: 1000 }, ctx.signal),
      api.get('/library/broken', undefined, ctx.signal),
    ]);
    if (!alive) return;
    errors = eRes.status === 'fulfilled' && Array.isArray(eRes.value) ? eRes.value : [];
    broken = bRes.status === 'fulfilled' ? bRes.value : { total: 0, missing: 0, unreadable: 0 };
    render();
  }

  async function retryErrors() {
    if (busy) return;
    busy = true;
    render();
    try {
      const r = await api.post('/index/retry-errors', {});
      showSnackbar(`Rimessi in coda ${formatNumber(r.retried || 0)} file. Avvia l’analisi per riprovarli.`);
      await loadAll();
    } catch (e) {
      showSnackbar(e.message || 'Impossibile riprovare gli errori.', { error: true });
    } finally {
      busy = false;
      render();
    }
  }

  async function checkBroken() {
    if (busy) return;
    busy = true;
    render();
    try {
      await api.post('/library/broken/check', {});
      showSnackbar('Controllo dei file sul disco avviato.');
      setTimeout(() => { if (alive) loadAll(); }, 1500);
    } catch (e) {
      showSnackbar(e.message || 'Impossibile avviare il controllo.', { error: true });
    } finally {
      busy = false;
      render();
    }
  }

  async function removeBroken() {
    const total = broken?.total || 0;
    if (!total || busy) return;
    const ok = await confirmDialog({
      title: `Rimuovere ${plural(total, 'voce', 'voci')} dal catalogo?`,
      message: 'Verranno tolte solo le voci dal catalogo di PhotoScan: nessun file sul disco verrà eliminato.',
      confirmLabel: 'Rimuovi dal catalogo',
      danger: true,
    });
    if (!ok) return;
    busy = true;
    render();
    try {
      const r = await api.post('/library/broken/remove', { confirm: true });
      showSnackbar(`Rimosse ${formatNumber(r.removed || 0)} voci dal catalogo.`);
      await loadAll();
    } catch (e) {
      showSnackbar(e.message || 'Rimozione non riuscita.', { error: true });
    } finally {
      busy = false;
      render();
    }
  }

  function render() {
    if (!alive) return;
    const header = h('header', { class: 'view-header' },
      h('div', { class: 'view-header-main' },
        h('h1', { class: 'view-title' }, 'File illeggibili e mancanti'),
        h('p', { class: 'view-subtitle' },
          'Elenco dei file che non è stato possibile leggere durante l’analisi o che non sono più presenti sul disco.')));

    if (errors === null) {
      host.replaceChildren(header, skeletonCard({ lines: 4 }));
      return;
    }

    const brokenTotal = broken?.total || 0;
    const catalogCard = h('section', { class: 'card', style: { padding: '20px', marginBottom: '16px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' } },
      h('div', {},
        h('h2', { class: 'md-typescale-title-medium', style: { margin: '0 0 4px' } }, 'Stato nel catalogo'),
        h('p', { class: 'muted md-typescale-body-small', style: { margin: 0 } },
          brokenTotal
            ? `${plural(brokenTotal, 'file danneggiato o mancante', 'file danneggiati o mancanti')} rilevati nel catalogo.`
            : 'Nessun file mancante o danneggiato segnalato nel catalogo.')),
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } },
        h('md-outlined-button', { disabled: busy, onclick: () => checkBroken() },
          icon('refresh', { slot: 'icon' }), 'Ricontrolla su disco'),
        brokenTotal
          ? h('md-filled-tonal-button', { disabled: busy, onclick: () => removeBroken() },
            icon('delete_sweep', { slot: 'icon' }), 'Rimuovi dal catalogo')
          : null));

    let errSection;
    if (!errors.length) {
      errSection = emptyState({
        icon: 'check_circle',
        title: 'Nessun file in errore',
        message: 'Tutti i file analizzati sono stati letti correttamente.',
      });
    } else {
      errSection = h('section', { class: 'card', style: { padding: '20px' } },
        h('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '12px' } },
          h('div', {},
            h('h2', { class: 'md-typescale-title-medium', style: { margin: 0 } },
              `Errori di analisi (${formatNumber(errors.length)})`),
            h('p', { class: 'muted md-typescale-body-small', style: { margin: '4px 0 0' } },
              'Puoi rimetterli in coda e riprovare l’analisi se il problema era temporaneo.')),
          h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
            h('md-filled-tonal-button', { disabled: busy, onclick: () => retryErrors() },
              icon('replay', { slot: 'icon' }), 'Riprova tutti'),
            h('md-text-button', { href: '#/cleanup?tab=index' },
              icon('manage_search', { slot: 'icon' }), 'Vai ad Analisi'))),
        h('div', { style: { display: 'grid', gap: '8px', maxHeight: '460px', overflow: 'auto' } },
          ...errors.map((it) => h('div', {
            style: {
              padding: '10px 12px',
              borderRadius: '8px',
              border: '1px solid var(--md-sys-color-outline-variant)',
              display: 'grid',
              gap: '4px',
            },
          },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
            icon('broken_image'),
            h('strong', { class: 'md-typescale-body-medium' }, friendlyReason(it.error))),
          h('code', { class: 'muted md-typescale-body-small', style: { overflowWrap: 'anywhere' } }, it.path || '—')))));
    }

    host.replaceChildren(header, catalogCard, errSection);
  }

  render();
  loadAll();

  return () => { alive = false; };
}
