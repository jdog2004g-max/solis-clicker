export const APP_VERSION = 'v46';

let deferredReg = null;
let waitingWorker = null;
let reloading = false;

function showUpdateBanner() {
  const banner = document.getElementById('pwaUpdateBanner');
  if (banner) banner.hidden = false;
}

function hideUpdateBanner() {
  const banner = document.getElementById('pwaUpdateBanner');
  if (banner) banner.hidden = true;
}

function wireWaitingWorker(worker) {
  if (!worker) return;
  waitingWorker = worker;
  showUpdateBanner();
}

export function initPWA({ onBeforeReload } = {}) {
  if (typeof document !== 'undefined') {
    const verEl = document.getElementById('appVersionBadge');
    if (verEl) verEl.textContent = `Version ${APP_VERSION}`;
  }
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  const btnNow = document.getElementById('btnPwaUpdateNow');
  const btnDismiss = document.getElementById('btnPwaUpdateDismiss');

  if (btnDismiss) {
    btnDismiss.addEventListener('click', () => hideUpdateBanner());
  }
  if (btnNow) {
    btnNow.addEventListener('click', () => {
      if (typeof onBeforeReload === 'function') onBeforeReload();
      if (waitingWorker) {
        waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      } else {
        window.location.reload();
      }
    });
  }

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    if (typeof onBeforeReload === 'function') onBeforeReload();
    window.location.reload();
  });

  navigator.serviceWorker.register('./sw.js', { scope: './' })
    .then((reg) => {
      deferredReg = reg;
      if (reg.waiting && navigator.serviceWorker.controller) {
        wireWaitingWorker(reg.waiting);
      }
      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            wireWaitingWorker(installing);
          }
        });
      });
    })
    .catch(() => {});
}

export async function forceRefreshApp({ onBeforeReload } = {}) {
  if (typeof onBeforeReload === 'function') onBeforeReload();
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = deferredReg || await navigator.serviceWorker.getRegistration('./');
      if (reg) {
        await reg.update();
        if (reg.waiting) {
          wireWaitingWorker(reg.waiting);
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          return;
        }
      }
    } catch {}
  }
  window.location.reload();
}
