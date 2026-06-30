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
      pushChartData(data.items); // alimente le canvas animé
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
      seriesOrder.length = 0;
      for (const k in series) delete series[k];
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

// ---------------------------------------------------------------------------
// Canvas animé : graphe live des métriques (animation continue + données réelles)
// ---------------------------------------------------------------------------
const MAX_POINTS = 60;
const series = {};        // label -> tableau de valeurs récentes
const seriesOrder = [];   // ordre d'apparition des séries
const COLORS = ['#4f8cff', '#34d399', '#f59e0b', '#ef4444', '#a78bfa'];

const canvas = document.getElementById('chart');
const cx = canvas.getContext('2d');

function resizeChart() {
  const dpr = window.devicePixelRatio || 1;
  const r = canvas.getBoundingClientRect();
  canvas.width = Math.max(1, r.width * dpr);
  canvas.height = Math.max(1, r.height * dpr);
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeChart);

function pushChartData(items) {
  (items || []).forEach((m) => {
    if (!series[m.label]) { series[m.label] = []; seriesOrder.push(m.label); }
    const arr = series[m.label];
    arr.push(parseFloat(m.value) || 0);
    if (arr.length > MAX_POINTS) arr.shift();
  });
}

let chartT = 0;
function drawChart() {
  chartT += 0.016;
  const w = canvas.clientWidth || canvas.width;
  const h = canvas.clientHeight || canvas.height;
  cx.clearRect(0, 0, w, h);

  // grille
  cx.strokeStyle = 'rgba(255,255,255,0.07)';
  cx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = (h / 4) * i + 0.5;
    cx.beginPath(); cx.moveTo(0, y); cx.lineTo(w, y); cx.stroke();
  }

  if (seriesOrder.length === 0) {
    // Pas encore de données : onde animée d'ambiance pour montrer que c'est vivant
    cx.strokeStyle = 'rgba(79,140,255,0.5)';
    cx.lineWidth = 3;
    cx.beginPath();
    for (let x = 0; x <= w; x += 6) {
      const y = h / 2 + Math.sin(x * 0.02 + chartT * 2) * (h * 0.18);
      x === 0 ? cx.moveTo(x, y) : cx.lineTo(x, y);
    }
    cx.stroke();
  } else {
    // Une ligne par série, normalisée sur sa propre amplitude
    seriesOrder.forEach((label, idx) => {
      const data = series[label];
      if (!data || data.length < 2) return;
      const min = Math.min(...data), max = Math.max(...data);
      const range = (max - min) || 1;
      const color = COLORS[idx % COLORS.length];
      const yOf = (v) => h - ((v - min) / range) * (h * 0.78) - h * 0.11;
      const xOf = (i) => (w * i) / (MAX_POINTS - 1);

      // remplissage dégradé sous la courbe
      const grad = cx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, color + '55');
      grad.addColorStop(1, color + '00');
      cx.beginPath();
      cx.moveTo(xOf(0), yOf(data[0]));
      data.forEach((v, i) => cx.lineTo(xOf(i), yOf(v)));
      cx.lineTo(xOf(data.length - 1), h);
      cx.lineTo(xOf(0), h);
      cx.closePath();
      cx.fillStyle = grad;
      cx.fill();

      // courbe
      cx.strokeStyle = color;
      cx.lineWidth = 3;
      cx.shadowColor = color;
      cx.shadowBlur = 14;
      cx.beginPath();
      data.forEach((v, i) => { i === 0 ? cx.moveTo(xOf(i), yOf(v)) : cx.lineTo(xOf(i), yOf(v)); });
      cx.stroke();

      // point pulsant à la fin
      const last = data.length - 1;
      const pulse = 5 + Math.sin(chartT * 4 + idx) * 2.5;
      cx.beginPath();
      cx.arc(xOf(last), yOf(data[last]), pulse, 0, Math.PI * 2);
      cx.fillStyle = color;
      cx.fill();
      cx.shadowBlur = 0;
    });
  }

  requestAnimationFrame(drawChart);
}

resizeChart();
drawChart();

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
