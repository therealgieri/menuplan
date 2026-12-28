/**
 * Kochmodus-Modul (Vollbild-Overlay) für Menüplan Schweiz.
 * Rechtskonform: nutzt ausschliesslich selbst eingegebene / lokal gespeicherte
 * Kochanleitungen + Link auf die Originalquelle (keine Fremdtext-Kopien).
 *
 * Features:
 * - Screen Wake Lock API (Bildschirm bleibt in der Küche wach)
 * - Integrierter Küchentimer (Presets + freie Minuten, Web-Audio-Signal)
 * - Skalierte Zutaten-Checkliste (sofort abhakbar)
 * - Grosse, touch-freundliche Schritt-für-Schritt-Karten (Zurück / Weiter)
 */

import { formatIngredientAmount } from './planner.js';
import { icon } from './icons.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function parseStepLines(text) {
  return String(text || '')
    .split(/\n+/)
    .map((line) => line.replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter(Boolean);
}

export function formatTimerSeconds(totalSec) {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

let sharedAudioCtx = null;

function ensureAudioContext() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function playTimerChime() {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    [0, 0.25, 0.5].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = offset === 0.5 ? 880 : 660;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.24);
    });
  } catch {
    // Audio optional
  }
}

export function createCookModeController({ getState, setState, getSource, showToast, getPhotosForRecipe, openLightbox }) {
  let rootEl = null;
  let active = null; // { recipe, portions }
  let checkedIng = new Set();
  let stepIndex = 0;
  let photoIndex = 0;
  let editingSteps = false;

  // Wake Lock
  let wakeLock = null;
  let wakeLockSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  let wakeLockActive = false;

  // Timer
  let timerTotalSec = 0;
  let timerRemainingSec = 0;
  let timerRunning = false;
  let timerDone = false;
  let timerHandle = null;

  function ensureRoot() {
    if (!rootEl) {
      rootEl = document.getElementById('cook-mode-root');
      if (!rootEl) {
        rootEl = document.createElement('div');
        rootEl.id = 'cook-mode-root';
        document.body.appendChild(rootEl);
      }
    }
    return rootEl;
  }

  function getStepsForRecipe(recipe) {
    const state = getState();
    const saved = state.recipeSteps && state.recipeSteps[recipe.id];
    if (Array.isArray(saved) && saved.length > 0) return saved;
    if (Array.isArray(recipe.steps) && recipe.steps.length > 0) return recipe.steps;
    return [];
  }

  async function requestWakeLock() {
    if (!wakeLockSupported) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLockActive = true;
      wakeLock.addEventListener('release', () => {
        wakeLockActive = false;
        if (active) render();
      });
    } catch {
      wakeLockActive = false;
    }
    if (active) render();
  }

  async function releaseWakeLock() {
    if (wakeLock) {
      try {
        await wakeLock.release();
      } catch {
        // egal
      }
      wakeLock = null;
    }
    wakeLockActive = false;
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'visible' && active && wakeLockSupported && !wakeLock) {
      requestWakeLock();
    }
  }

  function clearTimerInterval() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  function setTimerMinutes(minutes) {
    clearTimerInterval();
    const sec = Math.max(1, Math.round(Number(minutes) * 60));
    timerTotalSec = sec;
    timerRemainingSec = sec;
    timerRunning = false;
    timerDone = false;
    render();
  }

  function startPauseTimer() {
    if (timerRemainingSec <= 0) {
      if (timerTotalSec <= 0) return;
      timerRemainingSec = timerTotalSec;
      timerDone = false;
    }
    if (timerRunning) {
      clearTimerInterval();
      timerRunning = false;
      render();
      return;
    }
    ensureAudioContext();
    timerRunning = true;
    timerDone = false;
    timerHandle = setInterval(() => {
      timerRemainingSec -= 1;
      if (timerRemainingSec <= 0) {
        timerRemainingSec = 0;
        timerRunning = false;
        timerDone = true;
        clearTimerInterval();
        playTimerChime();
        if (navigator.vibrate) {
          try {
            navigator.vibrate([200, 100, 200]);
          } catch {
            // optional
          }
        }
        showToast('Timer abgelaufen!');
      }
      if (active) render();
    }, 1000);
    render();
  }

  function resetTimer() {
    clearTimerInterval();
    timerRemainingSec = timerTotalSec;
    timerRunning = false;
    timerDone = false;
    render();
  }

  function open(recipe, portions) {
    active = { recipe, portions: Number(portions || recipe.basePortions || 2) };
    checkedIng = new Set();
    stepIndex = 0;
    photoIndex = 0;
    editingSteps = false;
    document.body.classList.add('cook-mode-open');
    document.addEventListener('visibilitychange', handleVisibilityChange);
    if (wakeLockSupported) {
      requestWakeLock();
    }
    render();
  }

  function close() {
    active = null;
    editingSteps = false;
    clearTimerInterval();
    timerRunning = false;
    document.body.classList.remove('cook-mode-open');
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    releaseWakeLock();
    if (rootEl) rootEl.innerHTML = '';
  }

  function saveSteps(recipeId, rawText) {
    const steps = parseStepLines(rawText);
    const state = getState();
    const nextSteps = { ...(state.recipeSteps || {}) };
    if (steps.length > 0) {
      nextSteps[recipeId] = steps;
    } else {
      delete nextSteps[recipeId];
    }
    setState({ recipeSteps: nextSteps });
    stepIndex = 0;
    editingSteps = false;
    showToast(steps.length > 0 ? `${steps.length} Kochschritte lokal gespeichert` : 'Eigene Schritte entfernt');
    render();
  }

  function render() {
    if (!active) return;
    const { recipe, portions } = active;
    const src = getSource(recipe.source);
    const scale = portions / (recipe.basePortions || 2);
    const steps = getStepsForRecipe(recipe);
    const photos = typeof getPhotosForRecipe === 'function' ? getPhotosForRecipe(recipe) : [];
    if (photoIndex >= photos.length) photoIndex = Math.max(0, photos.length - 1);
    const hasDirect = recipe.linkType === 'direct' && recipe.url;
    const linkUrl = recipe.url || src.homeUrl;
    const linkLabel = hasDirect
      ? 'Original-Kochanleitung öffnen ↗'
      : `Bei ${src.label} öffnen ↗`;

    if (stepIndex >= steps.length) stepIndex = Math.max(0, steps.length - 1);

    const timerPct =
      timerTotalSec > 0
        ? Math.min(100, Math.round(((timerTotalSec - timerRemainingSec) / timerTotalSec) * 100))
        : 0;

    const checkedCount = checkedIng.size;
    const totalIng = (recipe.ingredients || []).length;

    const root = ensureRoot();
    root.innerHTML = `
      <div class="cook-overlay" role="dialog" aria-modal="true" aria-label="Kochmodus">
        <header class="cook-header">
          <div class="cook-header-title">
            <span class="kicker kicker-coral" style="margin-bottom:1px;">Kochmodus · ${portions} Portionen</span>
            <h2>${escapeHtml(recipe.title)}</h2>
          </div>
          <div class="cook-header-actions">
            ${
              wakeLockSupported
                ? `<button type="button" class="chip chip-sm ${wakeLockActive ? 'chip-ok' : ''}" data-cook="toggle-wakelock" title="Bildschirm wach halten">
                    ${wakeLockActive ? `${icon('sun', 13)} Display wach` : `${icon('moon', 13)} Display normal`}
                  </button>`
                : ''
            }
            <button type="button" class="icon-btn" data-cook="close" aria-label="Kochmodus beenden">×</button>
          </div>
        </header>

        <div class="cook-body">
          <!-- 1. Küchentimer -->
          <section class="card cook-card cook-timer-card ${timerDone ? 'timer-done' : ''}">
            <div class="cook-timer-top">
              <div>
                <span class="kicker kicker-teal" style="margin-bottom:2px;">Küchentimer</span>
                <div class="cook-timer-display tabular">${formatTimerSeconds(timerRemainingSec)}</div>
              </div>
              <div class="cook-timer-controls">
                <button type="button" class="btn ${timerRunning ? '' : 'btn-primary'} btn-sm" data-cook="timer-toggle" ${timerTotalSec <= 0 ? 'disabled' : ''}>
                  ${timerRunning ? 'Pause' : timerDone ? 'Nochmal' : 'Start'}
                </button>
                ${
                  timerTotalSec > 0
                    ? `<button type="button" class="btn btn-sm" data-cook="timer-reset">Reset</button>`
                    : ''
                }
              </div>
            </div>
            ${
              timerTotalSec > 0
                ? `<div class="progress-track" style="margin:10px 0 12px;"><div class="progress-fill ${timerDone ? 'over' : ''}" style="width:${timerPct}%;"></div></div>`
                : ''
            }
            <div class="chip-row" style="margin-top:8px;">
              ${[5, 10, 15, 20, 30]
                .map(
                  (m) => `<button type="button" class="chip chip-sm" data-cook="timer-preset" data-min="${m}">${m} Min.</button>`
                )
                .join('')}
              <form class="cook-timer-custom" data-cook="timer-custom-form">
                <input id="cook-timer-input" type="number" min="1" max="240" class="input tabular" placeholder="Min." aria-label="Eigene Minuten" />
                <button type="submit" class="btn btn-sm">Setzen</button>
              </form>
            </div>
          </section>

          <!-- 1b. Kochbuch-Fotos (falls vorhanden) -->
          ${
            photos.length > 0
              ? `<section class="card cook-card">
                  <div class="section-header" style="margin-bottom:10px;">
                    <div>
                      <span class="kicker kicker-coral" style="margin-bottom:2px;">Rezept-Fotos</span>
                      <h3 class="card-title" style="margin:0;">
                        ${photos.length > 1 ? `Seite ${photoIndex + 1} von ${photos.length}` : 'Abfotografiertes Rezept'}
                      </h3>
                    </div>
                    <button type="button" class="btn btn-sm btn-link" data-cook="zoom-photo">${icon('zoomIn', 14)} Vergrössern</button>
                  </div>
                  <button type="button" class="cook-photo-stage" data-cook="zoom-photo" aria-label="Rezept-Foto vergrössern">
                    <img src="${photos[photoIndex].dataUrl}" alt="${escapeHtml(recipe.title)} — Foto ${photoIndex + 1}" />
                  </button>
                  ${
                    photos.length > 1
                      ? `<div class="chip-row" style="margin-top:10px;">
                          ${photos
                            .map(
                              (_, idx) => `
                              <button type="button" class="chip chip-sm ${idx === photoIndex ? 'selected' : ''}" data-cook="select-photo" data-idx="${idx}">
                                Seite ${idx + 1}
                              </button>`
                            )
                            .join('')}
                        </div>`
                      : ''
                  }
                </section>`
              : ''
          }

          <!-- 2. Kochanleitung / Schritte -->
          <section class="card cook-card">
            <div class="section-header" style="margin-bottom:10px;">
              <div>
                <span class="kicker kicker-coral" style="margin-bottom:2px;">Kochanleitung</span>
                <h3 class="card-title" style="margin:0;">
                  ${
                    steps.length > 0 && !editingSteps
                      ? `Schritt ${stepIndex + 1} von ${steps.length}`
                      : 'Schritt für Schritt'
                  }
                </h3>
              </div>
              <button type="button" class="btn btn-sm" data-cook="toggle-edit-steps">
                ${editingSteps ? 'Abbrechen' : steps.length > 0 ? 'Schritte bearbeiten' : '+ Eigene Schritte'}
              </button>
            </div>

            ${
              editingSteps
                ? `<form data-cook="save-steps-form">
                    <p class="card-sub" style="margin-bottom:8px;">Gib deine Schritte ein (1 Schritt pro Zeile). Sie werden nur lokal auf deinem Gerät gespeichert.</p>
                    <textarea id="cook-steps-textarea" class="textarea cook-steps-textarea" placeholder="Zwiebeln fein hacken und in Olivenöl glasig dünsten.&#10;Reis beigeben und kurz mitrösten.&#10;Bouillon nach und nach zugiessen und ca. 20 Min. köcheln.">${escapeHtml(steps.join('\n'))}</textarea>
                    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
                      <button type="button" class="btn btn-sm" data-cook="toggle-edit-steps">Abbrechen</button>
                      <button type="submit" class="btn btn-primary btn-sm">Schritte speichern</button>
                    </div>
                  </form>`
                : steps.length > 0
                  ? `<div class="progress-track" style="margin:0 0 14px;">
                      <div class="progress-fill" style="width:${Math.round(((stepIndex + 1) / steps.length) * 100)}%;"></div>
                    </div>
                    <div class="cook-step-stage">
                      <p class="cook-step-text">${escapeHtml(steps[stepIndex])}</p>
                    </div>
                    <div class="cook-step-nav">
                      <button type="button" class="btn cook-nav-btn" data-cook="step-prev" ${stepIndex === 0 ? 'disabled' : ''}>
                        ← Zurück
                      </button>
                      <button type="button" class="btn btn-primary cook-nav-btn" data-cook="step-next">
                        ${stepIndex < steps.length - 1 ? 'Weiter →' : '✓ Fertig!'}
                      </button>
                    </div>
                    ${
                      linkUrl && recipe.source !== 'custom'
                        ? `<div class="cook-source-row">
                            <a class="btn btn-text-link btn-sm" href="${escapeHtml(linkUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(linkLabel)}</a>
                          </div>`
                        : ''
                    }`
                  : photos.length > 0
                    ? `<div class="cook-no-steps">
                        <p>Du kannst direkt von deinem abfotografierten Rezept oben kochen oder bei Bedarf eigene Text-Schritte ergänzen.</p>
                        <button type="button" class="btn btn-link btn-sm" data-cook="toggle-edit-steps">
                          + Eigene Text-Schritte ergänzen
                        </button>
                      </div>`
                    : `<div class="cook-no-steps">
                      <p>Für dieses Rezept öffnen wir die Original-Kochanleitung direkt auf <strong>${escapeHtml(src.domain)}</strong> — rechtlich sauber ohne Volltext-Kopie.</p>
                      ${
                        !hasDirect && recipe.searchQuery && recipe.source !== 'custom'
                          ? `<p class="cook-search-hint">Suchbegriff: <strong>«${escapeHtml(recipe.searchQuery)}»</strong></p>`
                          : ''
                      }
                      <div class="cook-cta-group">
                        ${
                          linkUrl && recipe.source !== 'custom'
                            ? `<a class="btn btn-primary btn-block" href="${escapeHtml(linkUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(linkLabel)}</a>`
                            : ''
                        }
                        <button type="button" class="btn btn-link btn-block" data-cook="toggle-edit-steps">
                          + Eigene Schritt-für-Schritt-Anleitung erfassen
                        </button>
                      </div>
                    </div>`
            }
          </section>

          <!-- 3. Skalierte Zutaten-Checkliste -->
          ${
            totalIng > 0
              ? `<section class="card cook-card">
                  <div class="section-header" style="margin-bottom:10px;">
                    <div>
                      <span class="kicker kicker-sage" style="margin-bottom:2px;">Mise en place</span>
                      <h3 class="card-title" style="margin:0;">Zutaten für ${portions} Portionen</h3>
                    </div>
                    <span class="chip chip-sm ${checkedCount === totalIng && totalIng > 0 ? 'chip-ok' : ''} tabular">
                      ${checkedCount}/${totalIng} bereit
                    </span>
                  </div>

                  <div class="cook-ing-list">
                    ${(recipe.ingredients || [])
                      .map((ing, idx) => {
                        const done = checkedIng.has(idx);
                        const qty = formatIngredientAmount((Number(ing.amount) || 0) * scale, ing.unit || '', ing.name);
                        return `
                          <button type="button" class="cook-ing-row ${done ? 'done' : ''}" data-cook="toggle-ing" data-idx="${idx}">
                            <span class="check-circle">${done ? '✓' : ''}</span>
                            <span class="cook-ing-label">
                              ${qty ? `<strong class="tabular">${escapeHtml(qty)}</strong> ` : ''}${escapeHtml(ing.name)}
                              ${ing.isLeftoverBase ? ` <span class="chip chip-sm chip-ok">${icon('recycle', 12)} Reste</span>` : ''}
                            </span>
                          </button>
                        `;
                      })
                      .join('')}
                  </div>
                </section>`
              : ''
          }
        </div>
      </div>
    `;

    // Events innerhalb des Kochmodus binden
    root.querySelectorAll('[data-cook]').forEach((el) => {
      const action = el.dataset.cook;
      if (el.tagName === 'FORM') {
        el.addEventListener('submit', (e) => {
          e.preventDefault();
          if (action === 'timer-custom-form') {
            const val = Number(root.querySelector('#cook-timer-input')?.value || 0);
            if (val > 0) setTimerMinutes(val);
          } else if (action === 'save-steps-form') {
            const txt = root.querySelector('#cook-steps-textarea')?.value || '';
            saveSteps(recipe.id, txt);
          }
        });
        return;
      }

      el.addEventListener('click', () => {
        if (action === 'close') {
          close();
        } else if (action === 'toggle-wakelock') {
          if (wakeLockActive) {
            releaseWakeLock().then(() => render());
          } else {
            requestWakeLock();
          }
        } else if (action === 'timer-preset') {
          setTimerMinutes(Number(el.dataset.min));
        } else if (action === 'timer-toggle') {
          startPauseTimer();
        } else if (action === 'timer-reset') {
          resetTimer();
        } else if (action === 'toggle-edit-steps') {
          editingSteps = !editingSteps;
          render();
        } else if (action === 'step-prev') {
          stepIndex = Math.max(0, stepIndex - 1);
          render();
        } else if (action === 'step-next') {
          if (stepIndex < steps.length - 1) {
            stepIndex += 1;
            render();
          } else {
            showToast('Guten Appetit!');
            close();
          }
        } else if (action === 'select-photo') {
          photoIndex = Number(el.dataset.idx);
          render();
        } else if (action === 'zoom-photo') {
          if (typeof openLightbox === 'function' && photos.length > 0) {
            openLightbox(photos, photoIndex, recipe.title);
          }
        } else if (action === 'toggle-ing') {
          const idx = Number(el.dataset.idx);
          if (checkedIng.has(idx)) checkedIng.delete(idx);
          else checkedIng.add(idx);
          render();
        }
      });
    });
  }

  return { open, close };
}
