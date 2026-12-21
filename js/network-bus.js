/**
 * Virtual "dirty" coax/serial network bus for 1980s/90s PC nodes.
 * Simulates baud-rate trickle, coax collisions, line noise, and NO CARRIER drops.
 */
export class VirtualNetworkBus {
  constructor({
    baudRate = 2400,
    noiseProbability = 0.015,
    dropProbability = 0.005,
    rng = Math.random,
  } = {}) {
    this.baudRate = baudRate;
    this.noiseProbability = noiseProbability;
    this.dropProbability = dropProbability;
    this.rng = rng;
    this.nodes = new Map();
    this.transmittingNode = null;
    this.listeners = new Set();
  }

  /** Register a node callback `(packet) => void` on the bus. */
  registerNode(nodeId, onReceive) {
    this.nodes.set(nodeId, onReceive);
  }

  unregisterNode(nodeId) {
    this.nodes.delete(nodeId);
  }

  /** Subscribe to bus telemetry events (collision, drop, noise, tx). */
  onEvent(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emitEvent(type, detail) {
    for (const listener of this.listeners) {
      listener({ type, detail, timestamp: Date.now() });
    }
  }

  /** Calculate transmission delay in ms for a payload at the configured baud rate. */
  getTransmissionDelayMs(byteLength) {
    const bytesPerSec = Math.max(1, this.baudRate / 10);
    return Math.ceil((byteLength / bytesPerSec) * 1000);
  }

  /** Inject random serial line noise into a string payload. */
  applyNoise(payload) {
    if (this.rng() >= this.noiseProbability || !payload.length) {
      return { payload, corrupted: false };
    }
    const noiseChars = ['~', '#', '@', '!', '^', '?'];
    const idx = Math.floor(this.rng() * payload.length);
    const char = noiseChars[Math.floor(this.rng() * noiseChars.length)];
    const corruptedPayload = payload.slice(0, idx) + char + payload.slice(idx + 1);
    return { payload: corruptedPayload, corrupted: true };
  }

  /**
   * Broadcast a payload from `fromNodeId` to all other registered nodes.
   * Returns `{ status: 'ok' | 'collision' | 'no_carrier', delayMs }`.
   */
  send(fromNodeId, payload) {
    if (this.rng() < this.dropProbability) {
      this.emitEvent('no_carrier', { fromNodeId });
      return { status: 'no_carrier', delayMs: 0 };
    }

    if (this.transmittingNode && this.transmittingNode !== fromNodeId) {
      this.emitEvent('collision', { fromNodeId, activeNode: this.transmittingNode });
      return { status: 'collision', delayMs: 0 };
    }

    const delayMs = this.getTransmissionDelayMs(payload.length);
    this.transmittingNode = fromNodeId;
    const { payload: finalPayload, corrupted } = this.applyNoise(payload);

    if (corrupted) {
      this.emitEvent('noise', { fromNodeId });
    }

    setTimeout(() => {
      this.transmittingNode = null;
      for (const [nodeId, handler] of this.nodes.entries()) {
        if (nodeId !== fromNodeId) {
          handler({ from: fromNodeId, payload: finalPayload, corrupted });
        }
      }
      this.emitEvent('tx_complete', { fromNodeId, bytes: payload.length, delayMs });
    }, delayMs);

    return { status: 'ok', delayMs };
  }
}
