import { VirtualNetworkBus } from '../js/network-bus.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

export async function runNetworkBusTests() {
  const results = [];

  function test(name, fn) {
    try {
      const maybePromise = fn();
      if (maybePromise instanceof Promise) {
        return maybePromise.then(
          () => results.push({ name, passed: true }),
          (err) => results.push({ name, passed: false, error: err.message })
        );
      }
      results.push({ name, passed: true });
    } catch (err) {
      results.push({ name, passed: false, error: err.message });
    }
    return Promise.resolve();
  }

  await test('calculates baud-rate transmission delay accurately', () => {
    const bus = new VirtualNetworkBus({ baudRate: 2400 });
    // 2400 baud ~= 240 bytes/sec -> 240 bytes = 1000ms
    assert(bus.getTransmissionDelayMs(240) === 1000, 'Expected 1000ms for 240 bytes at 2400 baud');
    assert(bus.getTransmissionDelayMs(24) === 100, 'Expected 100ms for 24 bytes at 2400 baud');
  });

  await test('delivers payload to other registered nodes without echoing to sender', async () => {
    const bus = new VirtualNetworkBus({ baudRate: 24000, noiseProbability: 0, dropProbability: 0 });
    const receivedByA = [];
    const receivedByB = [];

    bus.registerNode('NODE-A', (pkt) => receivedByA.push(pkt));
    bus.registerNode('NODE-B', (pkt) => receivedByB.push(pkt));

    const res = bus.send('NODE-A', 'ATDT 555-0199');
    assert(res.status === 'ok', 'Expected ok status');

    await new Promise((r) => setTimeout(r, res.delayMs + 20));
    assert(receivedByA.length === 0, 'Sender should not receive its own broadcast');
    assert(receivedByB.length === 1, 'Receiver should get 1 packet');
    assert(receivedByB[0].payload === 'ATDT 555-0199', 'Payload should match');
  });

  await test('detects coax collision when two nodes transmit simultaneously', () => {
    const bus = new VirtualNetworkBus({ baudRate: 1200, noiseProbability: 0, dropProbability: 0 });
    bus.registerNode('NODE-A', () => {});
    bus.registerNode('NODE-B', () => {});

    const first = bus.send('NODE-A', 'HELLO WORLD');
    const second = bus.send('NODE-B', 'COLLIDE');

    assert(first.status === 'ok', 'First transmission should start');
    assert(second.status === 'collision', 'Second simultaneous transmission should collide');
  });

  await test('simulates NO CARRIER drop when dropProbability is 1', () => {
    const bus = new VirtualNetworkBus({ dropProbability: 1, rng: () => 0.1 });
    const res = bus.send('NODE-A', 'PING');
    assert(res.status === 'no_carrier', 'Expected no_carrier status');
  });

  await test('injects line noise when noiseProbability is 1', () => {
    const bus = new VirtualNetworkBus({ noiseProbability: 1, dropProbability: 0, rng: () => 0.2 });
    const { payload, corrupted } = bus.applyNoise('HELLO');
    assert(corrupted === true, 'Expected corrupted=true');
    assert(payload !== 'HELLO', 'Expected payload to be altered');
  });

  await test('emits telemetry events and respects unregisterNode', async () => {
    const bus = new VirtualNetworkBus({ baudRate: 24000, noiseProbability: 0, dropProbability: 0 });
    const events = [];
    const received = [];

    const unsub = bus.onEvent((ev) => events.push(ev.type));
    bus.registerNode('NODE-A', () => {});
    bus.registerNode('NODE-B', (pkt) => received.push(pkt));
    bus.unregisterNode('NODE-B');

    const res = bus.send('NODE-A', 'TEST');
    await new Promise((r) => setTimeout(r, res.delayMs + 20));
    unsub();

    assert(received.length === 0, 'Unregistered node should not receive packets');
    assert(events.includes('tx_complete'), 'Expected tx_complete telemetry event');
  });

  await test('serves seabios.bin and vgabios.bin ROMs from assets/roms/', async () => {
    const sea = await fetch('../assets/roms/seabios.bin');
    const vga = await fetch('../assets/roms/vgabios.bin');
    assert(sea.ok && vga.ok, 'Expected both ROM files to be fetchable');
    const seaBuf = await sea.arrayBuffer();
    const vgaBuf = await vga.arrayBuffer();
    assert(seaBuf.byteLength > 100000, 'Expected seabios.bin to be >100KB');
    assert(vgaBuf.byteLength > 10000, 'Expected vgabios.bin to be >10KB');
  });

  await test('broadcasts from NODE-01 to both NODE-02 and NODE-03 on 3-node bus', async () => {
    const bus = new VirtualNetworkBus({ baudRate: 24000, noiseProbability: 0, dropProbability: 0 });
    const rx1 = [];
    const rx2 = [];
    const rx3 = [];

    bus.registerNode('NODE-01', (pkt) => rx1.push(pkt));
    bus.registerNode('NODE-02', (pkt) => rx2.push(pkt));
    bus.registerNode('NODE-03', (pkt) => rx3.push(pkt));

    const res = bus.send('NODE-01', 'HELLO_ALL_NODES');
    assert(res.status === 'ok', 'Expected ok status');

    await new Promise((r) => setTimeout(r, res.delayMs + 20));
    assert(rx1.length === 0, 'Sender NODE-01 should not receive its own broadcast');
    assert(rx2.length === 1 && rx2[0].from === 'NODE-01', 'NODE-02 should receive from NODE-01');
    assert(rx3.length === 1 && rx3[0].from === 'NODE-01', 'NODE-03 should receive from NODE-01');
  });

  await test('main.js configures 2 PCs with 4:3 CRT aspect ratio', async () => {
    const res = await fetch('../js/main.js');
    assert(res.ok, 'Expected js/main.js to be fetchable');
    const src = await res.text();
    assert(src.includes("['NODE-01', 'NODE-02']"), 'Expected 2-PC NODE_IDS');
    assert(src.includes('aspect-[4/3]'), 'Expected 4:3 CRT aspect ratio');
  });

  await test('loads v86 WASM runtime and ROMs for booting', async () => {
    assert(typeof window.V86 === 'function', 'Expected window.V86 to be loaded');
    const wasmRes = await fetch('../assets/v86/v86.wasm');
    assert(wasmRes.ok, 'Expected v86.wasm to be fetchable');
    const wasmBuf = await wasmRes.arrayBuffer();
    assert(wasmBuf.byteLength > 1000000, 'Expected v86.wasm to be >1MB');
  });

  return results;
}
