import * as Comlink from 'comlink';
import type { SimulationWorkerApi } from './worker';
import { SimulationEngine } from './engine';
import type { SimSnapshot } from './types';

export interface SimClientHandle {
  api: Comlink.Remote<SimulationWorkerApi> | SimulationWorkerApi;
  isWorker: boolean;
  terminate: () => void;
}

/**
 * Creates a Comlink client connected to the dedicated simulation Web Worker.
 * Falls back cleanly to an in-process SimulationEngine only if Web Workers are unavailable
 * (e.g. SSR or restricted test environments).
 */
export function createSimWorkerClient(): SimClientHandle {
  if (typeof Worker !== 'undefined') {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    const api = Comlink.wrap<SimulationWorkerApi>(worker);
    return {
      api,
      isWorker: true,
      terminate: () => {
        worker.terminate();
      },
    };
  }

  // Fallback for environments without Worker global
  const engine = new SimulationEngine({ seed: 42 });
  let listener: ((snap: SimSnapshot) => void) | null = null;
  const emit = () => {
    if (listener) listener(engine.getSnapshot());
  };

  const localApi: SimulationWorkerApi = {
    subscribe(cb) {
      listener = cb;
      emit();
    },
    unsubscribe() {
      listener = null;
    },
    getSnapshot: () => engine.getSnapshot(),
    reset: (seed) => {
      engine.reset(seed);
      emit();
      return engine.getSnapshot();
    },
    setRunning: (running) => {
      engine.setRunning(running);
      emit();
      return engine.getSnapshot();
    },
    setSpeed: (speed) => {
      engine.setSpeed(speed);
      emit();
      return engine.getSnapshot();
    },
    step: (deltaMs) => {
      engine.step(deltaMs);
      emit();
      return engine.getSnapshot();
    },
    addDevice: (d) => {
      engine.addDevice(d);
      emit();
      return engine.getSnapshot();
    },
    removeDevice: (id) => {
      engine.removeDevice(id);
      emit();
      return engine.getSnapshot();
    },
    addLink: (l) => {
      engine.addLink(l);
      emit();
      return engine.getSnapshot();
    },
    removeLink: (id) => {
      engine.removeLink(id);
      emit();
      return engine.getSnapshot();
    },
    setDevicePower: (id, s) => {
      engine.setDevicePower(id, s);
      emit();
      return engine.getSnapshot();
    },
    updateDeviceConfig: (id, p) => {
      engine.updateDeviceConfig(id, p);
      emit();
      return engine.getSnapshot();
    },
    setLinkState: (id, s) => {
      engine.setLinkState(id, s);
      emit();
      return engine.getSnapshot();
    },
    injectLoss: (id, item) => {
      engine.injectLoss(id, item);
      emit();
      return engine.getSnapshot();
    },
    runCommand: (id, cmd) => {
      const result = engine.runCommand(id, cmd);
      emit();
      return { result, snapshot: engine.getSnapshot() };
    },
    undo: () => {
      engine.undo();
      emit();
      return engine.getSnapshot();
    },
    redo: () => {
      engine.redo();
      emit();
      return engine.getSnapshot();
    },
    saveSnapshot: (name) => {
      engine.saveSnapshot(name);
      emit();
      return engine.getSnapshot();
    },
    restoreSnapshot: (name) => {
      engine.restoreSnapshot(name);
      emit();
      return engine.getSnapshot();
    },
    saveJson: () => engine.saveJson(),
    loadJson: (json) => {
      engine.loadJson(json);
      emit();
      return engine.getSnapshot();
    },
    getEvents: (filter) => engine.getEvents(filter),
  };

  return {
    api: localApi,
    isWorker: false,
    terminate: () => {
      listener = null;
    },
  };
}
