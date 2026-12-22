/**
 * Isolated Web Worker for a single 1980s/90s PC node.
 * Runs a per-node DOS command interpreter and bridges serial I/O to VirtualNetworkBus.
 */

let nodeId = 'NODE-01';
let currentDir = 'C:\\';

const virtualFS = {
  'C:\\': [
    { name: 'DOS', type: 'DIR', size: 0 },
    { name: 'AUTOEXEC.BAT', type: 'FILE', size: 128, content: '@ECHO OFF\nPROMPT $P$G\nVER' },
    { name: 'README.TXT', type: 'FILE', size: 210, content: 'Commands: HELP, DIR, CD, TYPE, VER, MEM, DATE, TIME, PING, TX <msg>, CLS, RESET.' },
  ],
  'C:\\DOS': [
    { name: 'COMMAND.COM', type: 'FILE', size: 54645, content: '[Binary DOS Command Interpreter]' },
    { name: 'HIMEM.SYS', type: 'FILE', size: 14208, content: '[XMS Memory Manager v3.10]' },
  ],
  'A:\\': [
    { name: 'GAMES', type: 'DIR', size: 0 },
    { name: 'BOOT.TXT', type: 'FILE', size: 84, content: 'Floppy Disk A: Mounted — Classic Beige Edition.' },
  ],
};

function resolvePath(target) {
  if (!target) return currentDir;
  const upper = target.trim().toUpperCase();
  if (upper === 'A:' || upper === 'A:\\') return 'A:\\';
  if (upper === 'C:' || upper === 'C:\\') return 'C:\\';
  if (upper === '..') {
    if (currentDir.length > 3) {
      const idx = currentDir.lastIndexOf('\\');
      return idx <= 2 ? 'C:\\' : currentDir.slice(0, idx);
    }
    return currentDir;
  }
  if (upper.startsWith('C:\\') || upper.startsWith('A:\\')) {
    return upper.length > 3 && upper.endsWith('\\') ? upper.slice(0, -1) : upper;
  }
  const base = currentDir.endsWith('\\') ? currentDir : `${currentDir}\\`;
  return `${base}${upper}`;
}

function out(text) {
  self.postMessage({ type: 'TERMINAL_LINE', payload: { nodeId, text } });
}

function runCommand(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return;

  const parts = trimmed.split(/\s+/);
  const cmd = parts[0].toUpperCase();
  const arg = parts.slice(1).join(' ');

  switch (cmd) {
    case 'HELP':
    case '?':
      out('Commands: DIR, CD, TYPE, VER, MEM, DATE, TIME, PING, TX <msg>, CLS, RESET');
      break;
    case 'VER':
      out(`MS-DOS Version 6.22 [${nodeId}]`);
      break;
    case 'MEM':
      out('655360 bytes conventional memory | 1048576 bytes extended');
      break;
    case 'DATE':
      out(`Current date: ${new Date().toDateString()}`);
      break;
    case 'TIME':
      out(`Current time: ${new Date().toLocaleTimeString()}`);
      break;
    case 'DIR': {
      const targetDir = resolvePath(arg || currentDir);
      const entries = virtualFS[targetDir];
      if (!entries) {
        out(`File not found - ${targetDir}`);
        break;
      }
      out(` Directory of ${targetDir}`);
      for (const e of entries) {
        out(e.type === 'DIR' ? `${e.name.padEnd(14)} <DIR>` : `${e.name.padEnd(14)} ${String(e.size).padStart(8)} bytes`);
      }
      break;
    }
    case 'CD':
    case 'CHDIR': {
      if (!arg) {
        out(currentDir);
        break;
      }
      const next = resolvePath(arg);
      if (virtualFS[next]) {
        currentDir = next;
        out(`Directory: ${currentDir}`);
      } else {
        out(`Invalid directory - ${arg}`);
      }
      break;
    }
    case 'TYPE': {
      if (!arg) {
        out('Required parameter missing');
        break;
      }
      const found = (virtualFS[currentDir] || []).find((e) => e.type === 'FILE' && e.name === arg.toUpperCase());
      out(found ? found.content : `File not found - ${arg.toUpperCase()}`);
      break;
    }
    case 'PING':
      self.postMessage({ type: 'SERIAL_OUT', payload: { nodeId, data: `PING FROM ${nodeId}` } });
      break;
    case 'TX':
      if (!arg) {
        out('Usage: TX <message>');
      } else {
        self.postMessage({ type: 'SERIAL_OUT', payload: { nodeId, data: arg } });
      }
      break;
    default:
      if (cmd === 'A:' || cmd === 'C:') {
        currentDir = `${cmd}\\`;
        out(`Switched to ${currentDir}`);
      } else {
        out(`Bad command or file name: ${cmd}`);
      }
  }
}

self.onmessage = (event) => {
  const { type, payload } = event.data || {};
  switch (type) {
    case 'INIT':
      nodeId = payload?.nodeId || nodeId;
      self.postMessage({
        type: 'READY',
        payload: { nodeId, mode: 'dos-shell', message: `[${nodeId}] MS-DOS 6.22 Ready. Type HELP.` },
      });
      break;
    case 'CMD_INPUT':
      runCommand(String(payload?.command || ''));
      break;
    case 'SERIAL_IN':
      out(`[RX from ${payload?.from || 'BUS'}] ${payload?.data || ''}`);
      break;
    case 'RESET':
      currentDir = 'C:\\';
      out(`[${nodeId}] Hardware RESET complete.`);
      break;
  }
};
