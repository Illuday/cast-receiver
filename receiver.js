'use strict';

/*
 * CUSTOM WEB RECEIVER (CAF)
 * Cette page tourne SUR la Chromecast. Elle écoute un canal de messages
 * personnalisé et met à jour le DOM en temps réel selon ce que le sender envoie.
 *
 * Le "namespace" doit être identique côté sender et receiver, et commencer
 * par "urn:x-cast:".
 *
 * Docs : https://developers.google.com/cast/docs/web_receiver
 */

const NAMESPACE = 'urn:x-cast:fr.handly.castdemo';

const context = cast.framework.CastReceiverContext.getInstance();

// ---------------------------------------------------------------------------
// Horloge locale (prouve que c'est une vraie app vivante sur la TV)
// ---------------------------------------------------------------------------
function tickClock() {
  document.getElementById('clock').textContent =
    new Date().toLocaleTimeString('fr-FR');
}
setInterval(tickClock, 1000);
tickClock();

// ---------------------------------------------------------------------------
// Rendu selon le type de message reçu
// ---------------------------------------------------------------------------
function handleMessage(data) {
  document.getElementById('last-msg').textContent =
    `dernier msg : ${data.type} @ ${new Date().toLocaleTimeString('fr-FR')}`;

  switch (data.type) {
    case 'title':
      document.getElementById('title').textContent = data.text;
      break;

    case 'theme':
      document.getElementById('app').dataset.theme = data.theme;
      break;

    case 'metrics':
      renderMetrics(data.items);
      break;

    case 'html':
      // ⚠️ injection HTML directe : OK pour une démo contrôlée.
      document.getElementById('freehtml').innerHTML = data.content;
      break;

    case 'notify':
      showToast(data.text);
      break;

    case 'clear':
      document.getElementById('metrics').innerHTML = '';
      document.getElementById('freehtml').innerHTML = '';
      document.getElementById('title').textContent = 'En attente de données…';
      break;

    default:
      console.warn('Type de message inconnu :', data.type);
  }
}

function renderMetrics(items) {
  const container = document.getElementById('metrics');
  container.innerHTML = '';
  (items || []).forEach((m) => {
    const card = document.createElement('div');
    card.className = 'metric-card';
    card.innerHTML = `
      <div class="label">${m.label}</div>
      <div class="value">${m.value}<span class="unit">${m.unit || ''}</span></div>`;
    container.appendChild(card);
  });
}

let toastTimer;
function showToast(text) {
  const toast = document.getElementById('toast');
  toast.textContent = text;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 4000);
}

// ---------------------------------------------------------------------------
// Écoute du canal custom + démarrage du receiver
// ---------------------------------------------------------------------------
context.addCustomMessageListener(NAMESPACE, (event) => {
  handleMessage(event.data);
});

// Sender connecté / déconnecté
context.addEventListener(cast.framework.system.EventType.SENDER_CONNECTED, () => {
  document.getElementById('conn-state').textContent = '● Sender connecté';
});
context.addEventListener(cast.framework.system.EventType.SENDER_DISCONNECTED, () => {
  document.getElementById('conn-state').textContent = '○ Sender déconnecté';
});

// On déclare notre namespace puis on démarre.
const options = new cast.framework.CastReceiverOptions();
options.customNamespaces = {
  [NAMESPACE]: cast.framework.system.MessageType.JSON,
};
// Pas de média lu ici : on désactive l'idle timeout pour rester affiché.
options.disableIdleTimeout = true;

context.start(options);
