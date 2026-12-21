/**
 * Isolated Web Worker for a single 1980s/90s PC node.
 * Designed to host a v86 / js-dos WASM emulator instance and bridge serial/VGA I/O
 * to the main-thread VirtualNetworkBus.
 */

let nodeId = 'NODE-01';
let emulator = null;

async function checkRomAvailability() {
  try {
    const res = await fetch('../assets/roms/seabios.bin', { method: 'HEAD' });
    return res.ok;
  } catch {
    return false;
  }
}

self.onmessage = async (event) => {
  const { type, payload } = event.data || {};

  switch (type) {
    case 'INIT': {
      nodeId = payload?.nodeId || nodeId;
      const hasRoms = await checkRomAvailability();

      if (hasRoms && typeof self.V86 !== 'undefined') {
        // Real v86 WASM initialization path when ROMs & libv86.js are present
        emulator = new self.V86({
          bios: { url: '../assets/roms/seabios.bin' },
          vga_bios: { url: '../assets/roms/vgabios.bin' },
          fda: { url: '../assets/disks/freedos.img' },
          autostart: true,
        });
        emulator.add_listener('serial0-output-char', (char) => {
          self.postMessage({ type: 'SERIAL_OUT', payload: { nodeId, data: char } });
        });
        self.postMessage({ type: 'READY', payload: { nodeId, mode: 'v86' } });
      } else {
        // Fallback stub until ROMs/v86 bundle are placed in assets/
        self.postMessage({
          type: 'READY',
          payload: {
            nodeId,
            mode: 'stub',
            message: `[${nodeId}] Worker online (stub mode — add v86 + ROMs in assets/roms/ to boot x86).`,
          },
        });
      }
      break;
    }

    case 'CMD_INPUT': {
      const cmd = String(payload?.command || '').trim();
      if (emulator && emulator.serial0_send) {
        emulator.serial0_send(cmd + '\r\n');
      } else {
        self.postMessage({
          type: 'SERIAL_OUT',
          payload: { nodeId, data: `[${nodeId}] TX -> ${cmd}` },
        });
      }
      break;
    }

    case 'SERIAL_IN': {
      const data = payload?.data || '';
      if (emulator && emulator.serial0_send) {
        emulator.serial0_send(data);
      } else {
        self.postMessage({
          type: 'TERMINAL_LINE',
          payload: { nodeId, text: `[RX from ${payload?.from || 'BUS'}] ${data}` },
        });
      }
      break;
    }

    case 'RESET': {
      if (emulator && emulator.restart) {
        emulator.restart();
      }
      self.postMessage({
        type: 'TERMINAL_LINE',
        payload: { nodeId, text: `[${nodeId}] Hardware RESET triggered.` },
      });
      break;
    }
  }
};
