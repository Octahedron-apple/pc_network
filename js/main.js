import { VirtualNetworkBus } from './network-bus.js';
import { RetroAudio } from './audio.js';

const nodesGridEl = document.getElementById('nodes-grid');
const clockEl = document.getElementById('dos-clock');
const busBaudLabelEl = document.getElementById('bus-baud-label');

const audio = new RetroAudio();
const bus = new VirtualNetworkBus({ baudRate: 2400 });
const NODE_IDS = ['NODE-01', 'NODE-02', 'NODE-03'];

let scanlinesEnabled = true;
const nodeControllers = new Map();

function pulseLed(el, activeClass, duration = 260) {
  if (!el) return;
  el.classList.remove('led-off');
  el.classList.add(activeClass);
  setTimeout(() => {
    el.classList.remove(activeClass);
    el.classList.add('led-off');
  }, duration);
}

function createNodeScreen(nodeId) {
  const wrapper = document.createElement('div');
  wrapper.className = 'monitor-bezel rounded-lg p-3 flex flex-col gap-2';

  wrapper.innerHTML = `
    <div class="flex items-center justify-between text-xs text-[#3d382e] px-1">
      <span class="font-bold">${nodeId}</span>
      <div class="flex items-center gap-3">
        <span class="flex items-center gap-1">
          <span data-carrier-led class="w-2 h-2 rounded-full led-off inline-block"></span>
          <span>CARRIER</span>
        </span>
        <span class="flex items-center gap-1">
          <span data-hdd-led class="w-2 h-2 rounded-full led-off inline-block"></span>
          <span>HDD</span>
        </span>
      </div>
    </div>
    <div data-crt class="crt-screen crt-scanlines rounded-md h-[42vh] min-h-[260px] flex flex-col overflow-hidden">
      <div data-output class="terminal-scroll flex-1 p-3 text-base sm:text-lg leading-snug overflow-y-auto whitespace-pre-wrap break-words"></div>
      <form data-form class="flex items-center gap-2 px-3 py-1.5 border-t border-current/20 bg-black/20">
        <label class="text-base sm:text-lg select-none shrink-0">C:\\&gt;</label>
        <input
          data-input
          type="text"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          aria-label="${nodeId} Command Input"
          class="w-full bg-transparent text-current text-base sm:text-lg outline-none"
        />
      </form>
    </div>
  `;

  nodesGridEl.appendChild(wrapper);

  const outputEl = wrapper.querySelector('[data-output]');
  const formEl = wrapper.querySelector('[data-form]');
  const inputEl = wrapper.querySelector('[data-input]');
  const carrierLedEl = wrapper.querySelector('[data-carrier-led]');
  const hddLedEl = wrapper.querySelector('[data-hdd-led]');

  function appendLine(text) {
    const div = document.createElement('div');
    div.textContent = text;
    outputEl.appendChild(div);
    outputEl.scrollTop = outputEl.scrollHeight;
  }

  const worker = new Worker('./workers/pc-node.worker.js', { type: 'module' });

  bus.registerNode(nodeId, (packet) => {
    pulseLed(carrierLedEl, 'led-carrier', 320);
    worker.postMessage({
      type: 'SERIAL_IN',
      payload: { from: packet.from, data: packet.payload },
    });
  });

  worker.onmessage = (event) => {
    const { type, payload } = event.data || {};
    if (type === 'READY') {
      appendLine(payload.message || `[${payload.nodeId}] Booted in ${payload.mode} mode.`);
    } else if (type === 'SERIAL_OUT') {
      pulseLed(hddLedEl, 'led-hdd', 180);
      const result = bus.send(nodeId, payload.data);
      appendLine(`${payload.data} (${result.status}, ${result.delayMs}ms)`);
    } else if (type === 'TERMINAL_LINE') {
      appendLine(payload.text);
    }
  };

  formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    const cmd = inputEl.value.trim();
    if (!cmd) return;
    inputEl.value = '';
    appendLine(`C:\\>${cmd}`);
    audio.playFloppySeek();
    worker.postMessage({ type: 'CMD_INPUT', payload: { command: cmd } });
  });

  worker.postMessage({ type: 'INIT', payload: { nodeId } });

  return { worker, appendLine };
}

for (const nodeId of NODE_IDS) {
  nodeControllers.set(nodeId, createNodeScreen(nodeId));
}

bus.onEvent(({ type, detail }) => {
  if (type === 'collision') {
    nodeControllers.get(detail.fromNodeId)?.appendLine(
      `!! COAX COLLISION (${detail.fromNodeId} vs ${detail.activeNode})`
    );
  } else if (type === 'no_carrier') {
    nodeControllers.get(detail.fromNodeId)?.appendLine('NO CARRIER');
  }
});

document.getElementById('toggle-scanlines')?.addEventListener('click', () => {
  scanlinesEnabled = !scanlinesEnabled;
  document.querySelectorAll('[data-crt]').forEach((el) => {
    el.classList.toggle('scanlines-off', !scanlinesEnabled);
  });
});

document.getElementById('btn-reset-all')?.addEventListener('click', () => {
  audio.playCarrierTone(980, 0.15);
  for (const { worker } of nodeControllers.values()) {
    worker.postMessage({ type: 'RESET' });
  }
});

function updateClock() {
  if (clockEl) {
    clockEl.textContent = new Date().toTimeString().slice(0, 8);
  }
}
updateClock();
setInterval(updateClock, 1000);

if (busBaudLabelEl) {
  busBaudLabelEl.textContent = `${bus.baudRate} BAUD // COAX-BUS`;
}
