import { VirtualNetworkBus } from './network-bus.js';
import { RetroAudio } from './audio.js';

const pcsGridEl = document.getElementById('pcs-grid');
const pillsEl = document.getElementById('pc-pills');
const clockEl = document.getElementById('dos-clock');

const MAX_PCS = 4;
const audio = new RetroAudio();
const bus = new VirtualNetworkBus({ baudRate: 2400 });

const pcs = [];
let activeIndex = 0;
let nextPcNumber = 1;

function pulseLed(el, activeClass, duration = 260) {
  if (!el) return;
  el.classList.remove('led-off');
  el.classList.add(activeClass);
  setTimeout(() => {
    el.classList.remove(activeClass);
    el.classList.add('led-off');
  }, duration);
}

function renderPills() {
  if (!pillsEl) return;
  pillsEl.innerHTML = '';
  pcs.forEach((pc, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = `PC ${idx + 1}`;
    btn.className = `hw-btn px-2.5 py-1 rounded text-xs font-bold ${
      idx === activeIndex ? 'ring-2 ring-[#2f2b23]' : 'opacity-75'
    }`;
    btn.addEventListener('click', () => focusPC(idx));
    pillsEl.appendChild(btn);
  });
}

function focusPC(index) {
  if (index < 0 || index >= pcs.length) return;
  activeIndex = index;
  const target = pcs[index];
  target.el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  target.inputEl.focus();
  renderPills();
}

function addPC() {
  if (pcs.length >= MAX_PCS) return;
  const nodeId = `NODE-0${nextPcNumber++}`;

  const pcEl = document.createElement('article');
  pcEl.className = 'pc-chassis snap-center shrink-0 rounded-xl p-4 flex flex-col gap-3.5 text-[#2f2b23] w-[92vw] sm:w-[75vw] md:w-[48%] max-w-[600px]';

  pcEl.innerHTML = `
    <div class="flex items-center justify-end px-1">
      <div class="flex items-center gap-3 text-xs text-[#4a4437]">
        <span class="flex items-center gap-1">
          <span class="w-2.5 h-2.5 rounded-full led-on inline-block"></span>
          <span>POWER</span>
        </span>
        <span class="flex items-center gap-1">
          <span data-carrier-led class="w-2.5 h-2.5 rounded-full led-off inline-block"></span>
          <span>CARRIER</span>
        </span>
        <span class="flex items-center gap-1">
          <span data-hdd-led class="w-2.5 h-2.5 rounded-full led-off inline-block"></span>
          <span>HDD</span>
        </span>
      </div>
    </div>

    <section class="monitor-bezel rounded-lg p-3 flex flex-col gap-3">
      <div data-crt class="crt-screen crt-scanlines rounded-md aspect-[4/3] w-full flex flex-col overflow-hidden">
        <div data-output class="terminal-scroll flex-1 p-3 text-base sm:text-lg leading-snug overflow-y-auto whitespace-pre-wrap break-words"></div>
        <form data-form class="flex items-center gap-2 px-3 py-2 border-t border-current/20 bg-black/20">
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

      <div class="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" data-quick="DIR" class="hw-btn px-2.5 py-1 rounded text-xs font-bold">DIR</button>
          <button type="button" data-quick="VER" class="hw-btn px-2.5 py-1 rounded text-xs font-bold">VER</button>
          <button type="button" data-quick="CLS" class="hw-btn px-2.5 py-1 rounded text-xs font-bold">CLS</button>
          <button type="button" data-scanlines class="hw-btn px-2.5 py-1 rounded text-xs font-bold">SCANLINES</button>
        </div>
        <button type="button" data-reset class="hw-btn px-2.5 py-1 rounded text-xs font-bold">RESET</button>
      </div>
    </section>

    <section class="grid grid-cols-12 gap-2.5 items-center">
      <div class="col-span-7 bg-[#c8bfa6] border-2 border-[#8c8269] rounded p-2.5 flex flex-col gap-1.5">
        <div class="flex items-center justify-between text-[11px] text-[#3d382e]">
          <span>DRIVE A: 5.25"</span>
          <span data-floppy-status>READY</span>
        </div>
        <div class="h-3 rounded-sm bg-[#4e493c] border-2 border-[#2b2720]"></div>
        <div class="flex justify-end">
          <button type="button" data-eject class="hw-btn px-2 py-0.5 rounded text-[11px] font-bold">EJECT / DIR A:</button>
        </div>
      </div>
      <div class="col-span-5 h-16 rounded border border-[#968c72] opacity-80 bg-[#b6ac92]"></div>
    </section>
  `;

  pcsGridEl.appendChild(pcEl);

  const crtEl = pcEl.querySelector('[data-crt]');
  const outputEl = pcEl.querySelector('[data-output]');
  const formEl = pcEl.querySelector('[data-form]');
  const inputEl = pcEl.querySelector('[data-input]');
  const carrierLedEl = pcEl.querySelector('[data-carrier-led]');
  const hddLedEl = pcEl.querySelector('[data-hdd-led]');
  const floppyStatusEl = pcEl.querySelector('[data-floppy-status]');
  let scanlinesEnabled = true;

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
      appendLine(payload.message || `[${payload.nodeId}] Booted.`);
    } else if (type === 'SERIAL_OUT') {
      pulseLed(hddLedEl, 'led-hdd', 180);
      const result = bus.send(nodeId, payload.data);
      appendLine(`TX -> ${payload.data} (${result.status}, ${result.delayMs}ms)`);
    } else if (type === 'TERMINAL_LINE') {
      appendLine(payload.text);
    }
  };

  function sendCommand(cmd) {
    if (!cmd) return;
    if (cmd.toUpperCase() === 'CLS') {
      outputEl.innerHTML = '';
      return;
    }
    if (cmd.toUpperCase() === 'RESET') {
      audio.playCarrierTone(980, 0.15);
      worker.postMessage({ type: 'RESET' });
      return;
    }
    appendLine(`C:\\>${cmd}`);
    audio.playFloppySeek();
    worker.postMessage({ type: 'CMD_INPUT', payload: { command: cmd } });
  }

  formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    const cmd = inputEl.value.trim();
    inputEl.value = '';
    sendCommand(cmd);
  });

  pcEl.querySelectorAll('[data-quick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sendCommand(btn.getAttribute('data-quick'));
      inputEl.focus();
    });
  });

  pcEl.querySelector('[data-scanlines]')?.addEventListener('click', () => {
    scanlinesEnabled = !scanlinesEnabled;
    crtEl.classList.toggle('scanlines-off', !scanlinesEnabled);
    inputEl.focus();
  });

  pcEl.querySelector('[data-reset]')?.addEventListener('click', () => {
    sendCommand('RESET');
    inputEl.focus();
  });

  pcEl.querySelector('[data-eject]')?.addEventListener('click', () => {
    floppyStatusEl.textContent = 'SEEKING...';
    pulseLed(hddLedEl, 'led-hdd', 400);
    audio.playFloppySeek();
    setTimeout(() => {
      floppyStatusEl.textContent = 'A: READ';
      sendCommand('DIR A:\\');
    }, 240);
  });

  worker.postMessage({ type: 'INIT', payload: { nodeId } });

  const controller = { nodeId, el: pcEl, inputEl, worker, appendLine };
  pcs.push(controller);
  renderPills();
  return controller;
}

function removePC() {
  if (pcs.length <= 1) return;
  const removed = pcs.pop();
  bus.unregisterNode(removed.nodeId);
  removed.worker.terminate();
  removed.el.remove();
  if (activeIndex >= pcs.length) {
    activeIndex = pcs.length - 1;
  }
  renderPills();
}

// Initialize with 2 PCs
addPC();
addPC();

document.getElementById('btn-prev-pc')?.addEventListener('click', () => {
  focusPC(Math.max(0, activeIndex - 1));
});

document.getElementById('btn-next-pc')?.addEventListener('click', () => {
  focusPC(Math.min(pcs.length - 1, activeIndex + 1));
});

document.getElementById('btn-add-pc')?.addEventListener('click', () => {
  addPC();
  focusPC(pcs.length - 1);
});

document.getElementById('btn-remove-pc')?.addEventListener('click', removePC);

bus.onEvent(({ type, detail }) => {
  const target = pcs.find((p) => p.nodeId === detail.fromNodeId);
  if (!target) return;
  if (type === 'collision') {
    target.appendLine(`!! COAX COLLISION (${detail.fromNodeId} vs ${detail.activeNode})`);
  } else if (type === 'no_carrier') {
    target.appendLine('NO CARRIER');
  }
});

function updateClock() {
  if (clockEl) {
    clockEl.textContent = new Date().toTimeString().slice(0, 8);
  }
}
updateClock();
setInterval(updateClock, 1000);
