import * as Comlink from 'comlink';
import { create } from 'zustand';
import { createSimWorkerClient, type SimClientHandle } from './workerClient';
import type {
  CommandResult,
  PowerState,
  SimDevice,
  SimDeviceConfig,
  SimLink,
  SimLossItem,
  SimSnapshot,
  SimSpeed,
} from './types';

interface SimStoreState {
  snapshot: SimSnapshot | null;
  ready: boolean;
  isWorker: boolean;
  lastCommandOutput: CommandResult | null;
  init: () => Promise<void>;
  dispose: () => void;
  reset: (seed?: number) => Promise<void>;
  setRunning: (running: boolean) => Promise<void>;
  setSpeed: (speed: SimSpeed) => Promise<void>;
  step: (deltaMs?: number) => Promise<void>;
  addDevice: (device: SimDevice) => Promise<void>;
  removeDevice: (deviceId: string) => Promise<void>;
  addLink: (link: SimLink) => Promise<void>;
  removeLink: (linkId: string) => Promise<void>;
  setDevicePower: (deviceId: string, state: PowerState) => Promise<void>;
  updateDeviceConfig: (deviceId: string, patch: Partial<SimDeviceConfig>) => Promise<void>;
  setLinkState: (linkId: string, state: SimLink['state']) => Promise<void>;
  injectLoss: (linkId: string, item: SimLossItem) => Promise<void>;
  runCommand: (deviceId: string, command: string) => Promise<CommandResult>;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
  saveSnapshot: (name: string) => Promise<void>;
  restoreSnapshot: (name: string) => Promise<void>;
  saveJson: () => Promise<string>;
  loadJson: (json: string) => Promise<void>;
}

let client: SimClientHandle | null = null;

/**
 * Shared Zustand store for ALL labs (Connect, Link Budget, Rack, Parts Lab, Learn).
 * Contains zero device simulation logic — only reads worker snapshots and dispatches commands.
 */
export const useSimStore = create<SimStoreState>((set) => ({
  snapshot: null,
  ready: false,
  isWorker: false,
  lastCommandOutput: null,

  async init() {
    if (client) return;
    client = createSimWorkerClient();
    const onSnap = (snap: SimSnapshot) => set({ snapshot: snap, ready: true });
    if (client.isWorker) {
      await client.api.subscribe(Comlink.proxy(onSnap));
    } else {
      await client.api.subscribe(onSnap);
    }
    const initial = await client.api.getSnapshot();
    set({ snapshot: initial, ready: true, isWorker: client.isWorker });
  },

  dispose() {
    if (!client) return;
    void client.api.unsubscribe();
    client.terminate();
    client = null;
    set({ ready: false, isWorker: false });
  },

  async reset(seed) {
    if (!client) return;
    set({ snapshot: await client.api.reset(seed) });
  },
  async setRunning(running) {
    if (!client) return;
    set({ snapshot: await client.api.setRunning(running) });
  },
  async setSpeed(speed) {
    if (!client) return;
    set({ snapshot: await client.api.setSpeed(speed) });
  },
  async step(deltaMs) {
    if (!client) return;
    set({ snapshot: await client.api.step(deltaMs) });
  },
  async addDevice(device) {
    if (!client) return;
    set({ snapshot: await client.api.addDevice(device) });
  },
  async removeDevice(deviceId) {
    if (!client) return;
    set({ snapshot: await client.api.removeDevice(deviceId) });
  },
  async addLink(link) {
    if (!client) return;
    set({ snapshot: await client.api.addLink(link) });
  },
  async removeLink(linkId) {
    if (!client) return;
    set({ snapshot: await client.api.removeLink(linkId) });
  },
  async setDevicePower(deviceId, state) {
    if (!client) return;
    set({ snapshot: await client.api.setDevicePower(deviceId, state) });
  },
  async updateDeviceConfig(deviceId, patch) {
    if (!client) return;
    set({ snapshot: await client.api.updateDeviceConfig(deviceId, patch) });
  },
  async setLinkState(linkId, state) {
    if (!client) return;
    set({ snapshot: await client.api.setLinkState(linkId, state) });
  },
  async injectLoss(linkId, item) {
    if (!client) return;
    set({ snapshot: await client.api.injectLoss(linkId, item) });
  },
  async runCommand(deviceId, command) {
    if (!client) {
      return { ok: false, output: ['Simulation not initialized'], source: 'simulated' };
    }
    const { result, snapshot } = await client.api.runCommand(deviceId, command);
    set({ snapshot, lastCommandOutput: result });
    return result;
  },
  async undo() {
    if (!client) return;
    set({ snapshot: await client.api.undo() });
  },
  async redo() {
    if (!client) return;
    set({ snapshot: await client.api.redo() });
  },
  async saveSnapshot(name) {
    if (!client) return;
    set({ snapshot: await client.api.saveSnapshot(name) });
  },
  async restoreSnapshot(name) {
    if (!client) return;
    set({ snapshot: await client.api.restoreSnapshot(name) });
  },
  async saveJson() {
    if (!client) return '{}';
    return client.api.saveJson();
  },
  async loadJson(json) {
    if (!client) return;
    set({ snapshot: await client.api.loadJson(json) });
  },
}));
