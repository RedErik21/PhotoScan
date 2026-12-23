// Organizza: anteprima interattiva delle cartelle proposte (/api/plan/folders/tree + /api/plan/folder),
// scelta destinazione e modalita' (Collegamenti hardlink vs Copia fisica) e applicazione (/api/apply/run).
import { h, icon } from '../ui/el.js';
import { api, onEvent } from '../api.js';
import { confirmDialog } from '../ui/dialog.js';
import { showSnackbar } from '../ui/snackbar.js';
import { formatBytes, formatNumber, plural } from '../ui/format.js';
import { skeletonCard, skeletonGrid } from '../ui/skeleton.js';
import { emptyState, errorState } from '../ui/empty-state.js';

const CSS_URL = new URL('../../css/view-folders.css', import.meta.url).href;
function loadCss() {
  if (document.querySelector('link[data-view-css="folders"]')) return;
  document.head.append(h('link', { rel: 'stylesheet', href: CSS_URL, dataset: { viewCss: 'folders' } }));
}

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
  loadCss();
  let alive = true;
  let preview = null;
  let linkMode = 'hardlink';
  let tree = null;
  let suggest = null;
  let selectedFolder = null;
  let folderItems = null;
  let folderLoading = false;
  let folderSeq = 0;
  let job = null;
  let busy = false;

  const host = h('div', { class: 'view folders-view' });
  root.replaceChildren(host);

  async function selectFolder(folderName) {
    if (!folderName) return;
    selectedFolder = folderName;
    folderLoading = true;
    const my = ++folderSeq;
    render();
    try {
      const res = await api.get('/plan/folder', { name: folderName, limit: 30, offset: 0 }, ctx.signal);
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
    const [p, tr, sg, st] = await Promise.allSettled([
      api.get('/apply/preview', undefined, ctx.signal),
      api.get('/plan/folders/tree', undefined, ctx.signal),
      api.get('/apply/suggest', undefined, ctx.signal),
      api.get('/settings', undefined, ctx.signal),
    ]);
    if (!alive) return;
    if (p.status === 'fulfilled') preview = p.value;
    if (st.status === 'fulfilled' && st.value?.link_mode) linkMode = st.value.link_mode;
    else if (preview?.link_mode) linkMode = preview.link_mode;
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

  async function setLinkMode(nextMode) {
    if (busy || linkMode === nextMode) return;
    busy = true;
    const prev = linkMode;
    linkMode = nextMode;
    render();
    try {
      await api.put('/settings', { link_mode: nextMode });
      showSnackbar(nextMode === 'copy' ? 'Modalità impostata su Copia fisica.' : 'Modalità impostata su Collegamenti (0 byte extra).');
      await loadAll();
    } catch (e) {
      linkMode = prev;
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
    const out = [];
    for (const n of nodes.slice(0, depth === 0 ? 60 : 35)) {
      const hasKids = Array.isArray(n.children) && n.children.length > 0;
      const active = !!(n.folder && n.folder === selectedFolder);
      out.push(h('button', {
        type: 'button',
        class: `folders-tree-row${active ? ' is-active' : ''}`,
        style: { paddingLeft: `${10 + depth * 16}px` },
        disabled: !n.folder,
        onclick: () => n.folder && selectFolder(n.folder),
      },
      icon(hasKids ? 'folder' : 'folder_open'),
      h('span', { class: 'folders-tree-name' }, n.name),
      h('span', { class: 'folders-tree-count' }, formatNumber(n.count))));
      if (hasKids) out.push(...renderTreeNodes(n.children, depth + 1));
    }
    return out;
  }

  function renderPhotoPreview() {
    if (!selectedFolder) {
      return h('div', { class: 'folders-preview-body' },
        h('p', { class: 'muted md-typescale-body-medium' }, 'Seleziona una cartella a sinistra per vedere l’anteprima delle foto.'));
    }
    const items = folderItems?.items || [];
    const total = folderItems?.total || 0;
    const head = h('div', { class: 'folders-pane-head' },
      h('h3', { class: 'folders-pane-title', title: selectedFolder }, selectedFolder),
      h('span', { class: 'folders-tree-count' }, plural(total, 'file', 'file')));

    if (folderLoading) {
      return h('div', { class: 'folders-preview-pane' },
        head,
        h('div', { class: 'folders-preview-body' },
          skeletonGrid(12, { tile: 112 })));
    }

    return h('div', { class: 'folders-preview-pane' },
      head,
      h('div', { class: 'folders-preview-body fs-panel-enter' },
        items.length
          ? h('div', { class: 'folders-photo-grid' }, ...items.map((f) => h('div', {
            class: 'folders-photo-tile',
            title: f.name,
          },
          h('img', {
            src: `/api/files/${f.id}/thumb?size=160`,
            alt: f.name,
            loading: 'lazy',
          }),
          f.kind === 'video' ? h('span', { class: 'folders-video-badge' }, 'VIDEO') : null)))
          : h('p', { class: 'muted md-typescale-body-small' }, 'Nessuna anteprima disponibile per questa cartella.'),
        total > items.length
          ? h('p', { class: 'muted md-typescale-body-small', style: { margin: 0 } },
            `Mostrati i primi ${formatNumber(items.length)} di ${formatNumber(total)} file.`)
          : null));
  }

  function render() {
    if (!alive) return;
    const subtitle = preview?.ok
      ? `${formatNumber(preview.folders)} cartelle · ${formatNumber(preview.total)} file · Spazio extra: ${formatBytes(preview.extra_bytes)} (liberi: ${formatBytes(preview.free_bytes)})`
      : 'Anteprima delle cartelle ordinate per anno, mese ed evento.';

    const header = h('header', { class: 'view-header folders-head' },
      h('div', { class: 'folders-head__copy' },
        h('h1', { class: 'view-title' }, 'Organizza'),
        h('p', { class: 'folders-head__sub md-typescale-body-medium' }, subtitle)),
      h('div', { class: 'folders-head__actions' },
        h('md-outlined-button', { disabled: busy || job?.state === 'running', onclick: () => rebuildPlan() },
          icon('refresh', { slot: 'icon' }), 'Ricalcola piano'),
        h('md-filled-button', {
          disabled: busy || !preview?.ok || !preview?.total || job?.state === 'running',
          onclick: () => applyPlan(),
        }, icon('create_new_folder', { slot: 'icon' }), 'Crea cartelle ordinate')));

    if (!preview && !tree) {
      host.replaceChildren(header, skeletonCard({ lines: 3 }), skeletonCard({ lines: 5 }));
      return;
    }

    const destInput = h('md-outlined-text-field', {
      class: 'folders-dest-input',
      label: 'Cartella di destinazione',
      value: preview?.output_dir || suggest?.path || '',
    });

    const showSuggest = suggest?.path && suggest.path !== preview?.output_dir;
    const isCopy = linkMode === 'copy';

    const configBar = h('section', { class: 'folders-config' },
      h('div', { class: 'folders-dest-row' },
        destInput,
        h('md-filled-tonal-button', { disabled: busy, onclick: () => setDestination(destInput.value) },
          icon('save', { slot: 'icon' }), 'Salva'),
        showSuggest
          ? h('md-outlined-button', {
            disabled: busy,
            title: 'Suggerisci una cartella sullo stesso disco per usare i collegamenti a 0 byte extra',
            onclick: () => { destInput.value = suggest.path; setDestination(suggest.path); },
          }, icon('auto_fix_high', { slot: 'icon' }), 'Stesso disco')
          : null),
      h('div', { class: 'folders-mode-seg', role: 'group', 'aria-label': 'Modalità' },
        h('button', {
          type: 'button',
          class: `folders-mode-btn${!isCopy ? ' is-active' : ''}`,
          disabled: busy,
          onclick: () => setLinkMode('hardlink'),
        }, icon('link'), h('span', {}, 'Collegamenti (0 byte)')),
        h('button', {
          type: 'button',
          class: `folders-mode-btn${isCopy ? ' is-active' : ''}`,
          disabled: busy,
          onclick: () => setLinkMode('copy'),
        }, icon('file_copy'), h('span', {}, 'Copia fisica'))),
      (preview && !preview.ok) || (preview?.warnings?.length)
        ? h('div', { class: 'folders-warnings' },
          preview && !preview.ok
            ? h('div', { class: 'callout callout--info' },
              icon('info'),
              h('p', { class: 'md-typescale-body-small', style: { margin: 0 } },
                preview.error || 'Imposta una cartella di destinazione valida per attivare la creazione.'))
            : null,
          ...(preview?.warnings || []).map((w) =>
            h('div', { class: 'callout callout--info' },
              icon('info'), h('p', { class: 'md-typescale-body-small', style: { margin: 0 } }, w))))
        : null);

    const jobBanner = job?.state === 'running'
      ? h('div', { class: 'callout callout--info', role: 'status' },
          h('md-linear-progress', { value: job.total > 0 ? job.done / job.total : undefined, indeterminate: !job.total }),
          h('p', { class: 'md-typescale-body-medium', style: { margin: 0 } }, job.message || 'Elaborazione in corso…'))
      : null;

    let workspace;
    if (tree?.length) {
      workspace = h('section', { class: 'folders-workspace' },
        h('div', { class: 'folders-tree-pane' },
          h('div', { class: 'folders-pane-head' },
            h('h2', { class: 'folders-pane-title' }, 'Anteprima cartelle proposte'),
            h('span', { class: 'folders-tree-count' }, formatNumber(preview?.folders || tree.length))),
          h('div', { class: 'folders-tree-list' }, ...renderTreeNodes(tree))),
        renderPhotoPreview());
    } else if (preview) {
      workspace = emptyState({
        icon: 'folder_copy',
        title: 'Nessuna cartella nel piano',
        message: 'Nessuna cartella nel piano: premi «Ricalcola piano» dopo l’analisi.',
        actionLabel: 'Ricalcola piano',
        onAction: () => rebuildPlan(),
      });
    } else {
      workspace = errorState({ title: 'Anteprima non disponibile', onRetry: loadAll });
    }

    host.replaceChildren(...[header, jobBanner, configBar, workspace].filter(Boolean));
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
