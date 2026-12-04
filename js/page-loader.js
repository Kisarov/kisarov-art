(() => {
  'use strict';

  const root = document.documentElement;
  try {
    root.dataset.theme = localStorage.getItem('portfolio-theme') === 'dark' ? 'dark' : 'light';
  } catch {
    root.dataset.theme = 'light';
  }

  if (new URLSearchParams(location.search).has('static')) return;

  const visitKey = 'portfolio-loader-complete';
  try {
    if (sessionStorage.getItem(visitKey)) return;
  } catch {
    const siteUrl = new URL('../', document.currentScript.src).href;
    const navigation = performance.getEntriesByType('navigation')[0];
    if (navigation?.type === 'reload' || navigation?.type === 'back_forward' || document.referrer.startsWith(siteUrl)) return;
  }

  root.dataset.pageLoading = '';
  const scriptSelector = 'script[src][defer]';
  const fontStylesheet = document.querySelector('link[data-page-fonts]');
  const geometryPath = document.currentScript.dataset.heroGeometry;
  const loadGeometry = geometryPath && !matchMedia('(max-width: 768px)').matches;
  const otherTasks = Number(Boolean(fontStylesheet)) + Number(Boolean(loadGeometry));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let scriptsDone = 0;
  let otherDone = 0;
  let shown = 0;
  let displayed = 0;
  let target = 0;
  let startValue = 0;
  let startTime = 0;
  let stamp;
  let frame = 0;
  let progress;
  let progressObserver;
  let visibleTailSteps = 1;

  function finish(loader) {
    progressObserver?.disconnect();
    try { sessionStorage.setItem(visitKey, '1'); } catch {}

    const spiral = loader?.querySelector('.page-loader__spiral path');
    if (spiral?.getAnimations && !reducedMotion.matches) {
      loader.classList.add('page-loader--revealing');
      Promise.allSettled(spiral.getAnimations().map(animation => animation.finished))
        .then(() => loader.remove());
    } else {
      loader?.remove();
    }

    delete root.dataset.pageLoading;
    document.dispatchEvent(new Event('page-loader:complete'));
  }

  function updateTrailFade() {
    progress.style.setProperty('--progress-fade-steps', Math.max(1, Math.min(displayed, visibleTailSteps)));
  }

  function renderProgress(percent) {
    const rows = document.createDocumentFragment();
    for (let value = percent; value > displayed; value--) {
      const row = document.createElement('span');
      row.className = 'page-loader__value';
      row.style.setProperty('--value', value);
      for (const character of `${String(value).padStart(3, '0')}%`) {
        const cell = document.createElement('span');
        cell.textContent = character;
        row.append(cell);
      }
      rows.append(row);
    }
    progress.firstElementChild.prepend(rows);
    displayed = percent;
    progress.style.setProperty('--progress-value', percent);
    progress.setAttribute('aria-valuenow', percent);
    updateTrailFade();
    stamp = progress.firstElementChild.firstElementChild.getAnimations?.()
      .find(animation => animation.animationName === 'page-loader-stamp');
  }

  function animate(time) {
    frame = 0;
    const elapsed = Math.min(1, Math.max(0, (time - startTime) / 550));
    const eased = elapsed < 0.5 ? 2 * elapsed ** 2 : 1 - 2 * (1 - elapsed) ** 2;
    shown = startValue + (target - startValue) * eased;
    const percent = elapsed === 1 ? target : Math.min(99, Math.floor(shown));
    const stamping = !reducedMotion.matches && stamp?.playState === 'running';
    if (progress && percent > displayed && !stamping) renderProgress(percent);
    if (elapsed < 1 || (progress && percent > displayed)) {
      frame = requestAnimationFrame(animate);
    } else if (target === 100) {
      const finalStamp = !reducedMotion.matches && stamp;
      Promise.allSettled(finalStamp ? [finalStamp.finished] : []).then(() => {
        setTimeout(() => finish(progress?.parentElement), finalStamp ? 40 : 150);
      });
    }
  }

  function updateProgress() {
    if (!progress) {
      progress = document.querySelector('.page-loader__progress');
      if (!progress && document.readyState === 'loading') return;
      if (progress) {
        progressObserver = new ResizeObserver(() => {
          const rowHeight = progress.querySelector('.page-loader__value').offsetHeight;
          if (!rowHeight) return;
          visibleTailSteps = Math.ceil((progress.clientHeight - rowHeight) / (2 * rowHeight));
          updateTrailFade();
        });
        progressObserver.observe(progress);
      }
    }

    const total = document.querySelectorAll(scriptSelector).length + otherTasks;
    const next = total ? Math.floor((scriptsDone + otherDone) / total * 100) : 100;
    if (next <= target) return;
    target = next;
    startValue = shown;
    startTime = performance.now();
    if (!frame) frame = requestAnimationFrame(animate);
  }

  function onScriptComplete(event) {
    if (!event.target.matches?.(scriptSelector)) return;
    scriptsDone += 1;
    updateProgress();
  }

  function onScriptsReady() {
    document.removeEventListener('load', onScriptComplete, true);
    document.removeEventListener('error', onScriptComplete, true);
    scriptsDone = document.querySelectorAll(scriptSelector).length;
    updateProgress();
  }

  function track(promise) {
    promise.then(() => {
      otherDone += 1;
      updateProgress();
    });
  }

  async function loadFonts() {
    if (fontStylesheet.media !== 'all' && !fontStylesheet.hasAttribute('data-font-error')) {
      await new Promise(resolve => {
        fontStylesheet.addEventListener('load', resolve, { once: true });
        fontStylesheet.addEventListener('error', resolve, { once: true });
      });
    }
    if (!fontStylesheet.sheet) return;

    await Promise.allSettled(fontStylesheet.dataset.pageFonts.split(',').map(font =>
      document.fonts.load(font, 'Aa Яя')
    ));
  }

  if (fontStylesheet) track(loadFonts());
  if (loadGeometry) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    window.portfolioHeroGeometry = fetch(new URL(geometryPath, document.baseURI), { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error(`Hero cube geometry: HTTP ${response.status}`);
        return response.arrayBuffer();
      })
      .catch(error => {
        console.warn('Hero cube:', error);
        return null;
      })
      .finally(() => clearTimeout(timeout));
    track(window.portfolioHeroGeometry);
  }

  document.addEventListener('load', onScriptComplete, true);
  document.addEventListener('error', onScriptComplete, true);
  document.addEventListener('DOMContentLoaded', onScriptsReady, { once: true });
})();
