import { VirtualNetworkBus } from './network-bus.js';
import { RetroAudio } from './audio.js';

const outputEl = document.getElementById('terminal-output');
const inputEl = document.getElementById('cmd-input');
const formEl = document.getElementById('command-form');
const crtScreenEl = document.getElementById('crt-screen');
const clockEl = document.getElementById('dos-clock');
const carrierLedEl = document.getElementById('carrier-led');
const hddLedEl = document.getElementById('hdd-led');
const nodeBannerEl = document.getElementById('node-banner');

const audio = new RetroAudio();
const bus = new VirtualNetworkBus({ baudRate: 2400 });

const activeNodeId = 'NODE-01';
let scanlinesEnabled = true;

function appendLine(text) {
  const div = document.createElement('div');
  div.textContent = text;
  outputEl.appendChild(div);
  outputEl.scrollTop = outputEl.scrollHeight;
}

function pulseLed(el, activeClass, duration = 260) {
  if (!el) return;
  el.classList.remove('led-off');
  el.classList.add(activeClass);
  setTimeout(() => {
    el.classList.remove(activeClass);
    el.classList.add('led-off');
  }, duration);
}

// Spawn primary node worker
const nodeWorker = new Worker('./workers/pc-node.worker.js', { type: 'module' });

bus.registerNode(activeNodeId, (packet) => {
  pulseLed(carrierLedEl, 'led-carrier', 320);
  nodeWorker.postMessage({
    type: 'SERIAL_IN',
    payload: { from: packet.from, data: packet.payload },
  });
});

bus.onEvent(({ type, detail }) => {
  if (type === 'collision') {
    appendLine(`!! COAX COLLISION (${detail.fromNodeId} vs ${detail.activeNode})`);
  } else if (type === 'no_carrier') {
    appendLine('NO CARRIER');
  }
});

nodeWorker.onmessage = (event) => {
  const { type, payload } = event.data || {};
  if (type === 'READY') {
    appendLine(payload.message || `[${payload.nodeId}] Booted in ${payload.mode} mode.`);
  } else if (type === 'SERIAL_OUT') {
    pulseLed(hddLedEl, 'led-hdd', 180);
    const result = bus.send(activeNodeId, payload.data);
    appendLine(`${payload.data} (${result.status}, ${result.delayMs}ms)`);
  } else if (type === 'TERMINAL_LINE') {
    appendLine(payload.text);
  }
};

nodeWorker.postMessage({ type: 'INIT', payload: { nodeId: activeNodeId } });

// Form submission
formEl?.addEventListener('submit', (e) => {
  e.preventDefault();
  const cmd = inputEl.value.trim();
  if (!cmd) return;
  inputEl.value = '';
  appendLine(`C:\\>${cmd}`);
  audio.playFloppySeek();
  nodeWorker.postMessage({ type: 'CMD_INPUT', payload: { command: cmd } });
});

// Display mode buttons
document.querySelectorAll('[data-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.getAttribute('data-mode');
    crtScreenEl.classList.remove('mode-amber', 'mode-vga');
    if (mode === 'amber') crtScreenEl.classList.add('mode-amber');
    if (mode === 'vga') crtScreenEl.classList.add('mode-vga');
    inputEl?.focus();
  });
});

document.getElementById('toggle-scanlines')?.addEventListener('click', () => {
  scanlinesEnabled = !scanlinesEnabled;
  crtScreenEl.classList.toggle('scanlines-off', !scanlinesEnabled);
  inputEl?.focus();
});

document.getElementById('btn-reset')?.addEventListener('click', () => {
  audio.playCarrierTone(980, 0.15);
  nodeWorker.postMessage({ type: 'RESET' });
});

// Live clock
function updateClock() {
  if (clockEl) {
    clockEl.textContent = new Date().toTimeString().slice(0, 8);
  }
}
updateClock();
setInterval(updateClock, 1000);

if (nodeBannerEl) {
  nodeBannerEl.textContent = `${activeNodeId} // ${bus.baudRate} BAUD // COAX-BUS`;
}
