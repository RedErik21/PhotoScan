// Impostazioni > Avanzate (per esperti): opzioni che cambiano il comportamento o la velocita' di elaborazione.
// Predefiniti sicuri: lasciando tutto com'e' il risultato non cambia. Dati da GET /api/settings, salvataggi immediati
// con PUT /api/settings (un campo alla volta), indipendenti dalla barra «Salva» della pagina.
import { h, icon } from '../ui/el.js';
import { api } from '../api.js';
import { skeletonList } from '../ui/skeleton.js';
import { showSnackbar } from '../ui/snackbar.js';
import { confirmDialog } from '../ui/dialog.js';
import { mountExpert } from './settings-expert.js';

const DEFAULTS = { faces_cluster_mode: 'exact', faces_topk: 50, apply_verify: 'full' };

const STYLE_ID = 'fs-settings-advanced-style';
const CSS = `
.adv-wrap { display: flex; flex-direction: column; gap: var(--sp-4); min-width: 0; }
.adv-card { display: flex; flex-direction: column; gap: var(--sp-3); min-width: 0; }
.adv-card__head { display: flex; align-items: center; gap: var(--sp-3); }
.adv-card__icon {
  display: grid; place-items: center; width: 36px; height: 36px; flex: none;
  border-radius: var(--shape-md);
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
}
.adv-card__icon--tonal {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}
.adv-card__title { margin: 0; color: var(--md-sys-color-on-surface); }
.adv-card__body { display: flex; flex-direction: column; gap: var(--sp-3); }
.adv-card md-outlined-select,
.adv-card md-outlined-text-field { width: 100%; max-width: 540px; }
.xp-details {
  border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: var(--shape-md);
  background: var(--md-sys-color-surface-container-low);
  padding: var(--sp-3) var(--sp-4);
}
.xp-details > summary {
  cursor: pointer; font-weight: 600; color: var(--md-sys-color-on-surface);
  list-style: none; display: flex; align-items: center; justify-content: space-between; gap: var(--sp-2);
}
.xp-details > summary::-webkit-details-marker { display: none; }
.xp-details > summary::after {
  content: 'expand_more'; font-family: 'Material Symbols Outlined'; font-size: 20px;
  color: var(--md-sys-color-on-surface-variant); transition: transform var(--dur-short) var(--motion-standard);
}
.xp-details[open] > summary::after { transform: rotate(180deg); }
.xp-details[open] > summary { margin-bottom: var(--sp-3); padding-bottom: var(--sp-2); border-bottom: 1px solid var(--md-sys-color-outline-variant); }
.adv-footer {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--sp-3);
  padding-top: var(--sp-2);
}
`;
function injectStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = CSS;
  document.head.append(st);
}

const callout = (kind, ic, title, ...body) => h('div', { class: `callout callout--${kind}`, role: 'status' },
  h('span', { class: 'callout__icon material-symbols-outlined', 'aria-hidden': 'true' }, ic),
  h('div', {}, h('p', { class: 'callout__title' }, title), ...body));
const hint = (text) => h('p', { class: 'settings-hint md-typescale-body-medium' }, text);
const errText = (e) => String(e?.message || e || '').replace(/^\w+Error: /, '');

/** Contenitore della scheda Avanzate (settings.js: mountSection(container, ctx) -> {destroy}). */
export async function mountSection(container) {
  injectStyle();
  let disposed = false;
  let expertMount = null;
  container.replaceChildren(skeletonList(3));
  let current = null;

  async function load() {
    try {
      current = await api.get('/settings');
      if (!disposed) render();
    } catch (e) {
      if (!disposed) container.replaceChildren(callout('error', 'error', 'Impossibile leggere le impostazioni', hint(errText(e))));
    }
  }

  /** Salva un campo subito. Ritorna true se il server lo ha accettato. */
  async function save(key, value) {
    try {
      current = await api.put('/settings', { [key]: value });
      showSnackbar('Impostazione salvata.');
      return true;
    } catch (e) {
      showSnackbar(errText(e), { error: true });
      return false;
    } finally {
      if (!disposed) render();
    }
  }

  function select(key, label, options) {
    const sel = h('md-outlined-select', { label, 'aria-label': label, value: String(current[key]) },
      ...options.map(([v, t]) => h('md-select-option', { value: v, selected: String(current[key]) === v || null },
        h('div', { slot: 'headline' }, t))));
    sel.addEventListener('change', () => save(key, sel.value));
    return sel;
  }

  function topkField() {
    const tf = h('md-outlined-text-field', { label: 'Vicini per volto', type: 'number', min: '5', max: '500', step: '1', value: String(current.faces_topk) });
    tf.addEventListener('change', () => {
      const n = Number(tf.value);
      if (!Number.isInteger(n) || n < 5 || n > 500) {
        showSnackbar('Inserisci un numero intero tra 5 e 500.', { error: true });
        tf.value = String(current.faces_topk);
        return;
      }
      save('faces_topk', n);
    });
    return tf;
  }

  function render() {
    const isApprox = current.faces_cluster_mode === 'approx';
    const reset = h('md-outlined-button', {
      onclick: async () => {
        const ok = await confirmDialog({ title: 'Ripristina predefiniti', message: 'Riporta le opzioni avanzate ai valori sicuri?', confirmLabel: 'Ripristina' });
        if (!ok) return;
        for (const [k, v] of Object.entries(DEFAULTS)) {
          try { current = await api.put('/settings', { [k]: v }); } catch (e) { showSnackbar(errText(e), { error: true }); return; }
        }
        showSnackbar('Predefiniti ripristinati.');
        render();
      },
    }, icon('restart_alt', { slot: 'icon' }), 'Ripristina predefiniti');

    const card = (ic, title, body, tonal = false) => h('section', { class: 'settings-card adv-card' },
      h('div', { class: 'adv-card__head' },
        h('span', { class: `adv-card__icon${tonal ? ' adv-card__icon--tonal' : ''}`, 'aria-hidden': 'true' }, icon(ic)),
        h('h3', { class: 'adv-card__title md-typescale-title-medium' }, title)),
      h('div', { class: 'adv-card__body' }, ...body.filter(Boolean)));

    expertMount?.destroy();
    expertMount = null;
    const expertSlot = h('div', { class: 'settings-stack' });
    const expertDetails = h('details', { class: 'xp-details' },
      h('summary', { class: 'md-typescale-body-large' }, 'Mostra calibrazione dei modelli e modelli personalizzati'),
      expertSlot);
    expertDetails.addEventListener('toggle', () => {
      if (expertDetails.open && !expertMount) {
        expertMount = mountExpert(expertSlot, {});
      }
    });

    container.replaceChildren(
      h('div', { class: 'adv-wrap' },
        callout('warning', 'warning', 'Sezione per esperti',
          hint('Queste opzioni cambiano il comportamento dell\'app. Con i valori predefiniti il risultato resta quello standard: '
            + 'modificale solo se sai cosa stai facendo. Ogni modifica si salva subito.')),

        card('face_retouching_natural', 'Raggruppamento volti', [
          select('faces_cluster_mode', 'Modalità di raggruppamento', [
            ['exact', 'Esatta — predefinita: confronta tutte le coppie di volti'],
            ['approx', 'Approssimata — più veloce su archivi grandi, può separare volti della stessa persona'],
          ]),
          isApprox ? topkField() : null,
          hint(isApprox
            ? 'Ogni volto viene confrontato solo con i suoi vicini più simili. Dopo il cambio, rilancia il riconoscimento volti: '
              + 'le persone già create non vengono ricalcolate da sole.'
            : 'La modalità esatta non perde nessun abbinamento. Usa l\'approssimata solo se il riconoscimento è troppo lento.'),
        ]),

        card('verified', 'Riapplicazione del piano', [
          select('apply_verify', 'Verifica dei file già presenti', [
            ['full', 'Completa — predefinita: verifica il contenuto (hash) dei file già copiati'],
            ['fast', 'Rapida — controlla solo la dimensione: non rilegge l\'archivio, ma non rileva un file danneggiato di pari dimensione'],
          ]),
          hint('La verifica completa rilegge tutto l\'archivio di destinazione a ogni riapplicazione. La rapida è più veloce ma '
            + 'non garantisce che i file in destinazione siano integri.'),
        ]),

        card('tune', 'Calibrazione e modelli personalizzati', [
          hint('Soglie e temperatura di ogni modello AI, preset dei modelli testati, calibrazione automatica sul tuo archivio '
            + 'e possibilità di usare un tuo modello di embedding.'),
          expertDetails,
        ]),

        card('description', 'Metadati Google Takeout', [
          hint('I file JSON accanto alle foto vengono riletti a ogni scansione: i nuovi sidecar sono trovati sempre. '
            + 'Non ci sono opzioni da scegliere.'),
        ], true),

        h('div', { class: 'adv-footer' },
          hint('Puoi tornare in qualsiasi momento ai valori sicuri predefiniti.'),
          reset)),
    );
  }

  load();
  return { destroy() { disposed = true; expertMount?.destroy(); } };
}
