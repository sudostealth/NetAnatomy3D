import * as Comlink from 'comlink';
import { SimulationEngine } from './engine';
import type {
  CommandResult,
  PowerState,
  SimDevice,
  SimDeviceConfig,
  SimEventFilter,
  SimLink,
  SimLossItem,
  SimSnapshot,
  SimSpeed,
} from './types';

const engine = new SimulationEngine({ seed: 42 });
let timer: ReturnType<typeof setInterval> | null = null;
let subscriber: ((snap: SimSnapshot) => void) | null = null;

function pushSnapshot(): void {
  if (subscriber) {
    subscriber(engine.getSnapshot());
  }
}

function stopLoop(): void {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

function startLoop(): void {
  stopLoop();
  timer = setInterval(() => {
    engine.advanceRealTime(250);
    pushSnapshot();
  }, 250);
}

export const workerApi = {
  subscribe(cb: (snap: SimSnapshot) => void): void {
    subscriber = cb;
    pushSnapshot();
  },
  unsubscribe(): void {
    subscriber = null;
  },
  getSnapshot(): SimSnapshot {
    return engine.getSnapshot();
  },
  reset(seed?: number): SimSnapshot {
    stopLoop();
    engine.setRunning(false);
    engine.reset(seed);
    const snap = engine.getSnapshot();
    pushSnapshot();
    return snap;
  },
  setRunning(running: boolean): SimSnapshot {
    engine.setRunning(running);
    if (running) startLoop();
    else stopLoop();
    const snap = engine.getSnapshot();
    pushSnapshot();
    return snap;
  },
  setSpeed(speed: SimSpeed): SimSnapshot {
    engine.setSpeed(speed);
    const snap = engine.getSnapshot();
    pushSnapshot();
    return snap;
  },
  step(deltaMs = 1000): SimSnapshot {
    engine.step(deltaMs);
    const snap = engine.getSnapshot();
    pushSnapshot();
    return snap;
  },
  addDevice(device: SimDevice): SimSnapshot {
    engine.addDevice(device);
    const snap = engine.getSnapshot();
    pushSnapshot();
    return snap;
  },
  removeDevice(deviceId: string): SimSnapshot {
    engine.removeDevice(deviceId);
    const snap = engine.getSnapshot();
    pushSnapshot();
    return snap;
  },
  addLink(link: SimLink): SimSnapshot {
    engine.addLink(link);
    const snap = engine.getSnapshot();
    pushSnapshot();
    return snap;
  },
  removeLink(linkId: string): SimSnapshot {
    engine.removeLink(linkId);
    const snap = engine.getSnapshot();
    pushSnapshot();
    return snap;
  },
  setDevicePower(deviceId: string, state: PowerState): SimSnapshot {
    engine.setDevicePower(deviceId, state);
    const snap = engine.getSnapshot();
    pushSnapshot();
    return snap;
  },
  updateDeviceConfig(deviceId: string, patch: Partial<SimDeviceConfig>): SimSnapshot {
    engine.updateDeviceConfig(deviceId, patch);
    const snap = engine.getSnapshot();
    pushSnapshot();
    return snap;
  },
  setLinkState(linkId: string, state: SimLink['state']): SimSnapshot {
    engine.setLinkState(linkId, state);
    const snap = engine.getSnapshot();
    pushSnapshot();
    return snap;
  },
  injectLoss(linkId: string, item: SimLossItem): SimSnapshot {
    engine.injectLoss(linkId, item);
    const snap = engine.getSnapshot();
    pushSnapshot();
    return snap;
  },
  runCommand(deviceId: string, command: string): { result: CommandResult; snapshot: SimSnapshot } {
    const result = engine.runCommand(deviceId, command);
    const snapshot = engine.getSnapshot();
    pushSnapshot();
    return { result, snapshot };
  },
  undo(): SimSnapshot {
    engine.undo();
    const snap = engine.getSnapshot();
    pushSnapshot();
    return snap;
  },
  redo(): SimSnapshot {
    engine.redo();
    const snap = engine.getSnapshot();
    pushSnapshot();
    return snap;
  },
  saveSnapshot(name: string): SimSnapshot {
    engine.saveSnapshot(name);
    const snap = engine.getSnapshot();
    pushSnapshot();
    return snap;
  },
  restoreSnapshot(name: string): SimSnapshot {
    engine.restoreSnapshot(name);
    const snap = engine.getSnapshot();
    pushSnapshot();
    return snap;
  },
  saveJson(): string {
    return engine.saveJson();
  },
  loadJson(json: string): SimSnapshot {
    engine.loadJson(json);
    const snap = engine.getSnapshot();
    pushSnapshot();
    return snap;
  },
  getEvents(filter?: SimEventFilter) {
    return engine.getEvents(filter);
  },
};

export type SimulationWorkerApi = typeof workerApi;

Comlink.expose(workerApi);
