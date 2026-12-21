// Organizza: anteprima interattiva delle cartelle proposte (/api/plan/folders/tree + /api/plan/folder),
// scelta destinazione e modalita' (Collegamenti hardlink vs Copia fisica) e applicazione (/api/apply/run).
import { h, icon } from '../ui/el.js';
import { api, onEvent } from '../api.js';
import { confirmDialog } from '../ui/dialog.js';
import { showSnackbar } from '../ui/snackbar.js';
import { formatBytes, formatNumber, plural } from '../ui/format.js';
import { skeletonCard } from '../ui/skeleton.js';
import { errorState } from '../ui/empty-state.js';

function firstLeafFolder(nodes) {
  if (!Array.isArray(nodes)) return null;
  for (const n of nodes) {
    if (n.folder && (!n.children || !n.children.length)) return n.folder;
    const sub = firstLeafFolder(n.children);
    if (sub) return sub;
    if (n.folder) return n.folder;
  }
  return null;
}

export async function mount(root, ctx) {
  let alive = true;
  let preview = null;
  let tree = null;
  let suggest = null;
  let selectedFolder = null;
  let folderItems = null;
  let folderLoading = false;
  let folderSeq = 0;
  let job = null;
  let busy = false;

  const host = h('div', { class: 'view', style: { maxWidth: '1160px', marginInline: 'auto' } });
  root.replaceChildren(host);

  async function selectFolder(folderName) {
    if (!folderName) return;
    selectedFolder = folderName;
    folderLoading = true;
    const my = ++folderSeq;
    render();
    try {
      const res = await api.get('/plan/folder', { name: folderName, limit: 24, offset: 0 }, ctx.signal);
      if (!alive || my !== folderSeq) return;
      folderItems = res;
    } catch {
      if (!alive || my !== folderSeq) return;
      folderItems = { folder: folderName, total: 0, items: [] };
    } finally {
      if (alive && my === folderSeq) {
        folderLoading = false;
        render();
      }
    }
  }

  async function loadAll() {
    const [p, tr, sg] = await Promise.allSettled([
      api.get('/apply/preview', undefined, ctx.signal),
      api.get('/plan/folders/tree', undefined, ctx.signal),
      api.get('/apply/suggest', undefined, ctx.signal),
    ]);
    if (!alive) return;
    if (p.status === 'fulfilled') preview = p.value;
    if (tr.status === 'fulfilled') tree = tr.value;
    if (sg.status === 'fulfilled') suggest = sg.value;
    if (!selectedFolder && tree?.length) {
      const first = firstLeafFolder(tree);
      if (first) {
        selectFolder(first);
        return;
      }
    }
    render();
  }

  async function setDestination(path) {
    if (!path || busy) return;
    busy = true;
    render();
    try {
      await api.post('/apply/destination', { path });
      showSnackbar('Cartella di destinazione salvata.');
      await loadAll();
    } catch (e) {
      showSnackbar(e.message || 'Destinazione non valida.', { error: true });
    } finally {
      busy = false;
      render();
    }
  }

  async function setLinkMode(linkMode) {
    if (busy) return;
    busy = true;
    render();
    try {
      await api.put('/settings', { link_mode: linkMode });
      await loadAll();
    } catch (e) {
      showSnackbar(e.message || 'Impossibile aggiornare la modalità.', { error: true });
    } finally {
      busy = false;
      render();
    }
  }

  async function rebuildPlan() {
    if (busy) return;
    busy = true;
    render();
    try {
      const res = await api.post('/plan/rebuild', {});
      job = { id: res.job_id, state: 'running', message: 'Calcolo del piano…', done: 0, total: 0 };
    } catch (e) {
      showSnackbar(e.message || 'Impossibile ricalcolare il piano.', { error: true });
    } finally {
      busy = false;
      render();
    }
  }

  async function applyPlan() {
    if (!preview?.ok || busy) return;
    const isLink = preview.link_mode === 'hardlink' && preview.same_volume && preview.hardlink_supported;
    const ok = await confirmDialog({
      title: 'Creare le cartelle ordinate?',
      message: isLink
        ? `Verranno organizzati ${formatNumber(preview.total)} file in ${formatNumber(preview.folders)} cartelle tramite collegamenti (0 byte di spazio extra). Le cartelle originali restano intatte.`
        : `Verranno copiati ${formatNumber(preview.total)} file in ${formatNumber(preview.folders)} cartelle (${formatBytes(preview.extra_bytes)} richiesti). Le cartelle originali restano intatte.`,
      confirmLabel: 'Crea cartelle',
    });
    if (!ok) return;
    busy = true;
    render();
    try {
      const res = await api.post('/apply/run', { confirm: true, fingerprint: preview.fingerprint });
      job = { id: res.job_id, state: 'running', message: 'Creazione cartelle…', done: 0, total: preview.total || 0 };
    } catch (e) {
      showSnackbar(e.message || 'Impossibile avviare la creazione.', { error: true });
    } finally {
      busy = false;
      render();
    }
  }

  function renderTreeNodes(nodes, depth = 0) {
    if (!Array.isArray(nodes) || !nodes.length) return [];
    return nodes.slice(0, depth === 0 ? 50 : 30).map((n) => {
      const hasKids = Array.isArray(n.children) && n.children.length > 0;
      const active = n.folder && n.folder === selectedFolder;
      const kids = hasKids ? renderTreeNodes(n.children, depth + 1) : [];
      const row = h('button', {
        type: 'button',
        disabled: !n.folder,
        onclick: () => n.folder && selectFolder(n.folder),
        style: {
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 10px',
          paddingLeft: `${10 + depth * 16}px`,
          border: '0',
          borderRadius: '8px',
          textAlign: 'left',
          cursor: n.folder ? 'pointer' : 'default',
          background: active ? 'var(--md-sys-color-secondary-container)' : 'transparent',
          color: active ? 'var(--md-sys-color-on-secondary-container)' : 'var(--md-sys-color-on-surface)',
        },
      },
      icon(hasKids ? 'folder' : 'folder_open'),
      h('span', { class: 'md-typescale-body-medium', style: { flex: '1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, n.name),
      h('span', { class: 'muted md-typescale-body-small', style: { flexShrink: '0' } }, formatNumber(n.count)));
      return h('div', {}, row, ...kids);
    });
  }

  function renderPhotoPreview() {
    if (!selectedFolder) {
      return h('p', { class: 'muted md-typescale-body-medium' }, 'Seleziona una cartella a sinistra per vedere l’anteprima delle foto.');
    }
    if (folderLoading) {
      return h('div', { style: { display: 'grid', gap: '8px' } },
        h('md-linear-progress', { indeterminate: true }),
        h('p', { class: 'muted md-typescale-body-small' }, 'Caricamento anteprima…'));
    }
    const items = folderItems?.items || [];
    const total = folderItems?.total || 0;
    return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
      h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' } },
        h('strong', { class: 'md-typescale-title-small' }, selectedFolder),
        h('span', { class: 'muted md-typescale-body-small' }, plural(total, 'file', 'file'))),
      items.length
        ? h('div', {
          style: {
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))',
            gap: '8px',
          },
        }, ...items.map((f) => h('div', {
          title: f.name,
          style: {
            aspectRatio: '1',
            borderRadius: '8px',
            overflow: 'hidden',
            background: 'var(--md-sys-color-surface-container-high)',
            position: 'relative',
          },
        },
        h('img', {
          src: `/api/files/${f.id}/thumb?size=160`,
          alt: f.name,
          loading: 'lazy',
          style: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
        }),
        f.kind === 'video'
          ? h('span', {
            style: {
              position: 'absolute', right: '4px', bottom: '4px',
              background: 'rgba(0,0,0,0.65)', color: '#fff',
              borderRadius: '4px', padding: '1px 4px', fontSize: '11px',
            },
          }, 'VIDEO')
          : null)))
        : h('p', { class: 'muted md-typescale-body-small' }, 'Nessuna anteprima disponibile per questa cartella.'),
      total > items.length
        ? h('p', { class: 'muted md-typescale-body-small', style: { margin: 0 } },
          `Mostrati i primi ${formatNumber(items.length)} di ${formatNumber(total)} file.`)
        : null);
  }

  function render() {
    if (!alive) return;
    const header = h('header', { class: 'view-header' },
      h('div', { class: 'view-header-main' },
        h('h1', { class: 'view-title' }, 'Organizza'),
        h('p', { class: 'view-subtitle' },
          'Anteprima delle cartelle proposte per anno, mese ed evento. Usa il tasto ? in alto per la guida completa.')));

    if (!preview && !tree) {
      host.replaceChildren(header, skeletonCard({ lines: 4 }), skeletonCard({ lines: 4 }));
      return;
    }

    const destInput = h('md-outlined-text-field', {
      label: 'Cartella di destinazione',
      value: preview?.output_dir || suggest?.path || '',
      style: { flex: '1', minWidth: '240px' },
    });
    const suggestBtn = suggest?.path ? h('md-text-button', {
      disabled: busy,
      onclick: () => { destInput.value = suggest.path; setDestination(suggest.path); },
    }, icon('auto_fix_high', { slot: 'icon' }), 'Suggerisci stesso disco') : null;

    const controlsCard = h('section', { class: 'card', style: { padding: '20px', marginBottom: '16px', display: 'grid', gap: '12px' } },
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' } },
        ...[
          destInput,
          h('md-filled-tonal-button', { disabled: busy, onclick: () => setDestination(destInput.value) },
            icon('save', { slot: 'icon' }), 'Salva destinazione'),
          suggestBtn,
        ].filter(Boolean)),
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' } },
        h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } },
          h('span', { class: 'muted md-typescale-body-small' }, 'Modalità:'),
          h('md-outlined-button', {
            disabled: busy,
            style: preview?.link_mode !== 'copy' ? { borderColor: 'var(--md-sys-color-primary)', fontWeight: '600' } : {},
            onclick: () => setLinkMode('hardlink'),
          }, icon('link', { slot: 'icon' }), 'Collegamenti (0 byte extra)'),
          h('md-outlined-button', {
            disabled: busy,
            style: preview?.link_mode === 'copy' ? { borderColor: 'var(--md-sys-color-primary)', fontWeight: '600' } : {},
            onclick: () => setLinkMode('copy'),
          }, icon('file_copy', { slot: 'icon' }), 'Copia fisica'),
          h('md-text-button', { disabled: busy, onclick: () => rebuildPlan() },
            icon('refresh', { slot: 'icon' }), 'Ricalcola piano')),
        preview?.ok
          ? h('md-filled-button', {
            disabled: busy || !preview.total || job?.state === 'running',
            onclick: () => applyPlan(),
          }, icon('create_new_folder', { slot: 'icon' }), 'Crea cartelle ordinate')
          : null),
      preview?.ok
        ? h('p', { class: 'muted md-typescale-body-small', style: { margin: 0 } },
          `${formatNumber(preview.folders)} cartelle · ${formatNumber(preview.total)} file · `
          + `Spazio extra richiesto: ${formatBytes(preview.extra_bytes)} (liberi: ${formatBytes(preview.free_bytes)})`)
        : (preview && !preview.ok
          ? h('p', { class: 'muted md-typescale-body-small', style: { margin: 0 } },
            preview.error || 'Imposta una cartella di destinazione valida per attivare la creazione.')
          : null),
      ...(preview?.warnings || []).map((w) =>
        h('div', { class: 'callout callout--info', style: { margin: 0 } },
          icon('info'), h('p', { class: 'md-typescale-body-small', style: { margin: 0 } }, w))));

    const jobBanner = job?.state === 'running'
      ? h('div', { class: 'callout callout--info', role: 'status', style: { marginBottom: '16px' } },
          h('md-linear-progress', { value: job.total > 0 ? job.done / job.total : undefined, indeterminate: !job.total }),
          h('p', { class: 'md-typescale-body-medium', style: { margin: 0 } }, job.message || 'Elaborazione in corso…'))
      : null;

    const splitPreview = h('section', { class: 'card', style: { padding: '20px' } },
      h('h2', { class: 'md-typescale-title-medium', style: { margin: '0 0 12px' } }, 'Anteprima cartelle proposte'),
      tree?.length
        ? h('div', {
          style: {
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '16px',
            alignItems: 'start',
          },
        },
        h('div', { style: { maxHeight: '460px', overflow: 'auto', paddingRight: '4px', borderRight: '1px solid var(--md-sys-color-outline-variant)' } },
          ...renderTreeNodes(tree)),
        h('div', { style: { minWidth: 0 } }, renderPhotoPreview()))
        : (preview
          ? h('p', { class: 'muted' }, 'Nessuna cartella nel piano: premi «Ricalcola piano» dopo l’analisi.')
          : errorState({ title: 'Anteprima non disponibile', onRetry: loadAll })));

    host.replaceChildren(...[header, jobBanner, controlsCard, splitPreview].filter(Boolean));
  }

  const offJob = onEvent('job', (j) => {
    if (!alive || !job || j.id !== job.id) return;
    job = j;
    if (j.state === 'done') {
      showSnackbar('Operazione completata!');
      job = null;
      loadAll();
      return;
    }
    if (j.state === 'error') {
      showSnackbar(j.error || 'Operazione non riuscita.', { error: true });
      job = null;
    }
    render();
  });

  render();
  loadAll();

  return () => {
    alive = false;
    offJob();
  };
}
