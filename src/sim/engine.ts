import type { DeviceCategory } from '../data/schemas';
import { evaluateSimLink } from './optical';
import {
  computeDdmSnapshot,
  deriveCableGlowState,
  derivePhysicalLedMap,
  isConsoleAvailable,
  pressResetButton as computeResetAction,
  type CableGlowState,
  type DdmSnapshot,
  type OpticModuleSpec,
  type ResetButtonResult,
} from './physical';
import { SeededRng } from './rng';
import { SimScheduler } from './scheduler';
import { registerBuiltinBehaviors } from './behaviors/builtin';
import { BehaviorRegistry } from './behaviors/registry';
import type { BehaviorContext } from './behaviors/types';
import {
  AddDeviceCommand,
  AddLinkCommand,
  InjectLossCommand,
  RemoveDeviceCommand,
  RemoveLinkCommand,
  SetDevicePowerCommand,
  SetLinkStateCommand,
  UpdateDeviceConfigCommand,
  type SimCommand,
  type SimCommandTarget,
} from './commands';
import type {
  CommandResult,
  PacketTraceHop,
  PowerState,
  SerializedSimState,
  SimDevice,
  SimDeviceConfig,
  SimEvent,
  SimEventFilter,
  SimFrame,
  SimLink,
  SimLossItem,
  SimPort,
  SimSceneGraph,
  SimSnapshot,
  SimSpeed,
} from './types';

function deepClone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export interface SimulationEngineOptions {
  seed?: number;
  name?: string;
  maxEventLog?: number;
  maxPacketTrace?: number;
  maxUndoStack?: number;
  maxFlowVisitsPerDevice?: number;
  tickIntervalMs?: number;
}

/**
 * Pure TypeScript, framework-free headless simulation engine.
 * Can run directly in Node/Vitest or inside a Comlink Web Worker.
 */
export class SimulationEngine {
  readonly registry = new BehaviorRegistry();
  private scene: SimSceneGraph;
  private rng: SeededRng;
  private scheduler = new SimScheduler();
  private eventLog: SimEvent[] = [];
  private packetTrace: PacketTraceHop[] = [];
  private eventSeq = 1;
  private hopSeq = 1;
  private logSeq = 1;
  private undoStack: SimCommand[] = [];
  private redoStack: SimCommand[] = [];
  private snapshots = new Map<string, SerializedSimState>();

  private readonly maxEventLog: number;
  private readonly maxPacketTrace: number;
  private readonly maxUndoStack: number;
  private readonly maxFlowVisitsPerDevice: number;
  private readonly tickIntervalMs: number;
  private readonly cmdTarget: SimCommandTarget;

  constructor(options: SimulationEngineOptions = {}) {
    const seed = options.seed ?? 42;
    this.maxEventLog = options.maxEventLog ?? 2000;
    this.maxPacketTrace = options.maxPacketTrace ?? 1000;
    this.maxUndoStack = options.maxUndoStack ?? 100;
    this.maxFlowVisitsPerDevice = options.maxFlowVisitsPerDevice ?? 4;
    this.tickIntervalMs = options.tickIntervalMs ?? 1000;

    this.rng = new SeededRng(seed);
    this.scene = {
      version: 1,
      name: options.name ?? 'Untitled Lab Scene',
      seed,
      devices: {},
      links: {},
    };

    registerBuiltinBehaviors(this.registry);

    this.cmdTarget = {
      putDevice: (d) => this.internalPutDevice(d),
      deleteDevice: (id) => this.internalDeleteDevice(id),
      putLink: (l) => this.internalPutLink(l),
      deleteLink: (id) => this.internalDeleteLink(id),
      applyDevicePower: (id, state) => this.internalSetPower(id, state),
      applyDeviceConfig: (id, cfg) => this.internalSetConfig(id, cfg),
      applyLinkState: (id, st) => this.internalSetLinkState(id, st),
      putLossItem: (lid, item) => this.internalPutLoss(lid, item),
      deleteLossItem: (lid, id) => this.internalDeleteLoss(lid, id),
    };
  }

  private makeContext(): BehaviorContext {
    return {
      simTimeMs: this.scheduler.getTimeMs(),
      rng: this.rng,
      emitEvent: (ev) => this.emitEvent(ev),
      appendDeviceLog: (device, severity, facility, message) =>
        this.appendDeviceLog(device, severity, facility, message),
      recordHop: (hop) => this.recordHop(hop),
      forwardFrame: (deviceId, outPortId, frame) => this.transmitFrame(deviceId, outPortId, frame),
      scheduleIn: (delayMs, label, run) => this.scheduler.scheduleIn(delayMs, label, run),
      getDevice: (id) => this.scene.devices[id],
      maxFlowVisitsPerDevice: this.maxFlowVisitsPerDevice,
    };
  }

  private emitEvent(ev: Omit<SimEvent, 'seq' | 'simTimeMs'>): void {
    this.eventLog.push({
      ...ev,
      seq: this.eventSeq++,
      simTimeMs: this.scheduler.getTimeMs(),
    });
    if (this.eventLog.length > this.maxEventLog) {
      this.eventLog.splice(0, this.eventLog.length - this.maxEventLog);
    }
  }

  private appendDeviceLog(
    device: SimDevice,
    severity: 'info' | 'warn' | 'error' | 'debug',
    facility: string,
    message: string,
  ): void {
    device.runtime.logs.push({
      seq: this.logSeq++,
      simTimeMs: this.scheduler.getTimeMs(),
      severity,
      facility,
      message,
      source: 'simulated',
    });
    if (device.runtime.logs.length > 200) {
      device.runtime.logs.splice(0, device.runtime.logs.length - 200);
    }
  }

  private recordHop(hop: Omit<PacketTraceHop, 'seq' | 'simTimeMs'>): void {
    this.packetTrace.push({
      ...hop,
      seq: this.hopSeq++,
      simTimeMs: this.scheduler.getTimeMs(),
    });
    if (this.packetTrace.length > this.maxPacketTrace) {
      this.packetTrace.splice(0, this.packetTrace.length - this.maxPacketTrace);
    }
  }

  private refreshDeviceLeds(device: SimDevice): void {
    const merged: Record<string, SimDevice['runtime']['leds'][string]> = {};
    for (const behavior of this.registry.resolve(device.behaviors)) {
      if (behavior.ledMap) Object.assign(merged, behavior.ledMap(device));
    }
    device.runtime.leds = merged;
  }

  private recomputeAllLinks(): void {
    // Reset port link states before recalculating from links
    for (const dev of Object.values(this.scene.devices)) {
      for (const p of Object.values(dev.ports)) {
        p.linkState = 'down';
      }
    }

    for (const link of Object.values(this.scene.links)) {
      const devA = this.scene.devices[link.a.deviceId];
      const devB = this.scene.devices[link.b.deviceId];
      const res = evaluateSimLink(link, devA, devB);
      const prevState = link.state;
      link.state = res.derivedState;
      link.errorRate = res.errorRate;
      link.opticalBudget = res.optical
        ? { value: res.optical.budget, source: res.optical.source }
        : undefined;
      link.compatibility = res.compat
        ? { value: res.compat, source: 'datasheet' }
        : undefined;

      const portA = devA?.ports[link.a.portId];
      const portB = devB?.ports[link.b.portId];
      if (portA) portA.linkState = link.state;
      if (portB) portB.linkState = link.state;

      if (prevState !== link.state) {
        this.emitEvent({
          kind: res.optical?.alarmA && res.optical.alarmA !== 'none' ? 'optical' : 'link',
          severity: link.state === 'down' ? 'warn' : 'info',
          linkId: link.id,
          deviceId: devA?.id,
          portId: portA?.id,
          message: `Link ${link.label ?? link.id} changed ${prevState} -> ${link.state}${
            res.optical?.budget ? ` (Rx ${res.optical.budget.estimatedRxDbm} dBm)` : ''
          }`,
          source: 'simulated',
        });
      }
    }

    for (const dev of Object.values(this.scene.devices)) {
      this.refreshDeviceLeds(dev);
    }
  }

  private internalPutDevice(device: SimDevice): void {
    if (!device.behaviors || device.behaviors.length === 0) {
      device.behaviors = this.registry.getIdsForCategory(device.category);
    }
    this.scene.devices[device.id] = device;
    this.recomputeAllLinks();
    this.emitEvent({
      kind: 'config',
      severity: 'info',
      deviceId: device.id,
      message: `Added ${device.config.hostname} (${device.modelRef})`,
      source: 'simulated',
    });
  }

  private internalDeleteDevice(deviceId: string): { device: SimDevice; detachedLinks: SimLink[] } | null {
    const dev = this.scene.devices[deviceId];
    if (!dev) return null;
    const detachedLinks: SimLink[] = [];
    for (const [lid, link] of Object.entries(this.scene.links)) {
      if (link.a.deviceId === deviceId || link.b.deviceId === deviceId) {
        detachedLinks.push(deepClone(link));
        delete this.scene.links[lid];
      }
    }
    delete this.scene.devices[deviceId];
    this.recomputeAllLinks();
    return { device: deepClone(dev), detachedLinks };
  }

  private internalPutLink(link: SimLink): void {
    this.scene.links[link.id] = link;
    this.recomputeAllLinks();
    this.emitEvent({
      kind: 'link',
      severity: 'info',
      linkId: link.id,
      message: `Connected ${link.a.deviceId}:${link.a.portId} <-> ${link.b.deviceId}:${link.b.portId} (${link.medium}, ${link.lengthKm} km)`,
      source: 'simulated',
    });
  }

  private internalDeleteLink(linkId: string): SimLink | null {
    const l = this.scene.links[linkId];
    if (!l) return null;
    delete this.scene.links[linkId];
    this.recomputeAllLinks();
    return deepClone(l);
  }

  private internalSetPower(deviceId: string, state: PowerState): PowerState | null {
    const dev = this.scene.devices[deviceId];
    if (!dev) return null;
    const prev = dev.powerState;
    dev.powerState = state;
    const ctx = this.makeContext();
    for (const b of this.registry.resolve(dev.behaviors)) {
      b.onPower?.(ctx, dev, state);
    }
    this.recomputeAllLinks();
    this.emitEvent({
      kind: 'power',
      severity: 'info',
      deviceId: dev.id,
      message: `${dev.config.hostname} power ${prev} -> ${state}`,
      source: 'simulated',
    });
    return prev;
  }

  private internalSetConfig(deviceId: string, nextConfig: SimDeviceConfig): SimDeviceConfig | null {
    const dev = this.scene.devices[deviceId];
    if (!dev) return null;
    const prev = deepClone(dev.config);
    dev.config = nextConfig;
    const ctx = this.makeContext();
    for (const b of this.registry.resolve(dev.behaviors)) {
      b.onConfigChange?.(ctx, dev, prev, nextConfig);
    }
    this.recomputeAllLinks();
    this.emitEvent({
      kind: 'config',
      severity: 'info',
      deviceId: dev.id,
      message: `Updated config on ${dev.config.hostname}`,
      source: 'simulated',
    });
    return prev;
  }

  private internalSetLinkState(linkId: string, state: SimLink['state']): SimLink['state'] | null {
    const link = this.scene.links[linkId];
    if (!link) return null;
    const prev = link.state;
    link.state = state;
    this.recomputeAllLinks();
    return prev;
  }

  private internalPutLoss(linkId: string, item: SimLossItem): boolean {
    const link = this.scene.links[linkId];
    if (!link) return false;
    link.lossItems.push(item);
    this.recomputeAllLinks();
    this.emitEvent({
      kind: 'optical',
      severity: 'warn',
      linkId,
      message: `Added ${item.lossDb} dB loss (${item.label}) on ${link.label ?? linkId}`,
      source: item.source,
    });
    return true;
  }

  private internalDeleteLoss(linkId: string, lossId: string): SimLossItem | null {
    const link = this.scene.links[linkId];
    if (!link) return null;
    const idx = link.lossItems.findIndex((x) => x.id === lossId);
    if (idx === -1) return null;
    const [removed] = link.lossItems.splice(idx, 1);
    this.recomputeAllLinks();
    return removed;
  }

  /** Execute a reversible command and push it onto the undo stack */
  executeCommand(cmd: SimCommand): void {
    cmd.execute(this.cmdTarget);
    this.undoStack.push(cmd);
    if (this.undoStack.length > this.maxUndoStack) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  undo(): boolean {
    const cmd = this.undoStack.pop();
    if (!cmd) return false;
    cmd.undo(this.cmdTarget);
    this.redoStack.push(cmd);
    return true;
  }

  redo(): boolean {
    const cmd = this.redoStack.pop();
    if (!cmd) return false;
    cmd.execute(this.cmdTarget);
    this.undoStack.push(cmd);
    return true;
  }

  // ---- Convenience mutation API backed by undo/redo commands ----

  addDevice(device: SimDevice): void {
    this.executeCommand(new AddDeviceCommand(device));
  }

  removeDevice(deviceId: string): void {
    this.executeCommand(new RemoveDeviceCommand(deviceId));
  }

  addLink(link: SimLink): void {
    this.executeCommand(new AddLinkCommand(link));
  }

  removeLink(linkId: string): void {
    this.executeCommand(new RemoveLinkCommand(linkId));
  }

  setDevicePower(deviceId: string, state: PowerState): void {
    this.executeCommand(new SetDevicePowerCommand(deviceId, state));
  }

  updateDeviceConfig(deviceId: string, patch: Partial<SimDeviceConfig>): void {
    const dev = this.scene.devices[deviceId];
    if (!dev) return;
    this.executeCommand(new UpdateDeviceConfigCommand(deviceId, { ...dev.config, ...patch }));
  }

  setLinkState(linkId: string, state: SimLink['state']): void {
    this.executeCommand(new SetLinkStateCommand(linkId, state));
  }

  injectLoss(linkId: string, item: SimLossItem): void {
    this.executeCommand(new InjectLossCommand(linkId, item));
  }

  /** Helper factory to create a fully initialized SimDevice with seeded MACs */
  createDevice(params: {
    id: string;
    modelRef: string;
    category: DeviceCategory;
    hostname: string;
    mgmtIp?: string;
    ports: Array<
      Partial<SimPort> & { id: string; type: SimPort['type']; medium: SimPort['medium'] }
    >;
    powerState?: PowerState;
    config?: Partial<SimDeviceConfig>;
    specSource?: SimDevice['specSource'];
  }): SimDevice {
    const ports: Record<string, SimPort> = {};
    for (const p of params.ports) {
      const mac =
        p.mac ??
        `02:${this.rng.hexByte()}:${this.rng.hexByte()}:${this.rng.hexByte()}:${this.rng.hexByte()}:${this.rng.hexByte()}`;
      ports[p.id] = {
        id: p.id,
        label: p.label ?? p.id,
        type: p.type,
        medium: p.medium,
        adminUp: p.adminUp ?? true,
        linkState: 'down',
        speedGbps: p.speedGbps ?? 1,
        duplex: p.duplex ?? 'full',
        mac,
        ip: p.ip,
        vlanPvid: p.vlanPvid,
        taggedVlans: p.taggedVlans,
        passive: p.passive,
        internalPeerPortId: p.internalPeerPortId,
        moduleRef: p.moduleRef,
        txPowerDbm: p.txPowerDbm,
        rxPowerDbm: p.rxPowerDbm,
        rxSensitivityDbm: p.rxSensitivityDbm,
        overloadDbm: p.overloadDbm,
        opticalAlarm: 'none',
        rxFrames: 0,
        txFrames: 0,
        rxBytes: 0,
        txBytes: 0,
        crcErrors: 0,
        drops: 0,
        ber: 0,
        sourceMeta: p.sourceMeta ?? { speedSource: 'typical' },
      };
    }

    return {
      id: params.id,
      modelRef: params.modelRef,
      category: params.category,
      powerState: params.powerState ?? 'on',
      config: {
        hostname: params.hostname,
        mgmtIp: params.mgmtIp,
        ...params.config,
      },
      ports,
      runtime: {
        uptimeMs: 0,
        cpuPct: 0,
        tempC: 28,
        macTable: {},
        arpTable: {},
        leds: {},
        logs: [],
        seenFlows: {},
      },
      behaviors: this.registry.getIdsForCategory(params.category),
      specSource: params.specSource ?? 'datasheet',
    };
  }

  /** Find the link attached to (deviceId, portId) and return the opposite endpoint */
  private findPeer(
    deviceId: string,
    portId: string,
  ): { link: SimLink; peerDeviceId: string; peerPortId: string } | null {
    for (const link of Object.values(this.scene.links)) {
      if (link.a.deviceId === deviceId && link.a.portId === portId) {
        return { link, peerDeviceId: link.b.deviceId, peerPortId: link.b.portId };
      }
      if (link.b.deviceId === deviceId && link.b.portId === portId) {
        return { link, peerDeviceId: link.a.deviceId, peerPortId: link.a.portId };
      }
    }
    return null;
  }

  /** Transmit a frame out of a port onto its attached link (schedules hop arrival) */
  transmitFrame(deviceId: string, outPortId: string, frame: SimFrame): void {
    const srcDev = this.scene.devices[deviceId];
    const srcPort = srcDev?.ports[outPortId];
    if (!srcDev || !srcPort || !srcPort.adminUp) return;

    const peer = this.findPeer(deviceId, outPortId);
    if (!peer || peer.link.state === 'down') {
      srcPort.drops++;
      this.emitEvent({
        kind: 'frame-drop',
        severity: 'warn',
        deviceId,
        portId: outPortId,
        linkId: peer?.link.id,
        flowId: frame.flowId,
        message: `${srcDev.config.hostname}:${outPortId} link down, dropped ${frame.payloadKind}`,
        source: 'simulated',
      });
      return;
    }

    srcPort.txFrames++;
    srcPort.txBytes += frame.sizeBytes;
    this.emitEvent({
      kind: 'frame-tx',
      severity: 'debug',
      deviceId,
      portId: outPortId,
      linkId: peer.link.id,
      flowId: frame.flowId,
      message: `${srcDev.config.hostname}:${outPortId} TX ${frame.payloadKind} (${frame.sizeBytes}B)`,
      source: 'simulated',
    });

    // Propagation latency (~5 µs/km fiber, min 1 ms discrete slot for clean event ordering)
    const latencyMs = Math.max(1, Math.round(peer.link.lengthKm * 0.5) + 1);
    const frameCopy = deepClone(frame);

    this.scheduler.scheduleIn(latencyMs, `rx:${peer.peerDeviceId}:${peer.peerPortId}`, () => {
      const dstDev = this.scene.devices[peer.peerDeviceId];
      const dstPort = dstDev?.ports[peer.peerPortId];
      if (!dstDev || !dstPort || peer.link.state === 'down') return;

      // Optical BER / CRC error simulation when errorRate > 0 (low margin / overload / flapping)
      if (peer.link.errorRate > 0 && this.rng.chance(peer.link.errorRate)) {
        dstPort.crcErrors++;
        dstPort.drops++;
        dstPort.ber = Math.max(dstPort.ber, Number((peer.link.errorRate * 1e-4).toExponential(2)));
        this.emitEvent({
          kind: 'frame-drop',
          severity: 'warn',
          deviceId: dstDev.id,
          portId: dstPort.id,
          linkId: peer.link.id,
          flowId: frameCopy.flowId,
          message: `CRC error on ${dstDev.config.hostname}:${dstPort.id} (errRate=${peer.link.errorRate})`,
          source: 'simulated',
        });
        this.appendDeviceLog(
          dstDev,
          'warn',
          'interface',
          `CRC error on ${dstPort.id} (optical margin/BER alert)`,
        );
        return;
      }

      dstPort.rxFrames++;
      dstPort.rxBytes += frameCopy.sizeBytes;
      this.emitEvent({
        kind: 'frame-rx',
        severity: 'debug',
        deviceId: dstDev.id,
        portId: dstPort.id,
        linkId: peer.link.id,
        flowId: frameCopy.flowId,
        message: `${dstDev.config.hostname}:${dstPort.id} RX ${frameCopy.payloadKind}`,
        source: 'simulated',
      });

      const ctx = this.makeContext();
      for (const b of this.registry.resolve(dstDev.behaviors)) {
        const handled = b.onFrame?.(ctx, dstDev, dstPort.id, frameCopy);
        if (handled) break;
      }
      this.refreshDeviceLeds(dstDev);
    });
  }

  /** Run a CLI command against a device (e.g. '/log print', 'show logging', 'ping 10.0.0.2') */
  runCommand(deviceId: string, command: string): CommandResult {
    const dev = this.scene.devices[deviceId];
    if (!dev) {
      return { ok: false, output: [`Unknown device: ${deviceId}`], source: 'simulated' };
    }
    const ctx = this.makeContext();
    this.emitEvent({
      kind: 'command',
      severity: 'info',
      deviceId,
      message: `${dev.config.hostname}$ ${command}`,
      source: 'simulated',
    });
    for (const b of this.registry.resolve(dev.behaviors)) {
      const res = b.onCommand?.(ctx, dev, command);
      if (res) return res;
    }
    return { ok: false, output: [`Unsupported command: ${command}`], source: 'simulated' };
  }

  // ---- Clock controls ----

  setRunning(running: boolean): void {
    this.scheduler.setRunning(running);
  }

  setSpeed(speed: SimSpeed): void {
    this.scheduler.setSpeed(speed);
  }

  /** Advance one logical tick (runs device onTick + background BER/CRC counters + queued events) */
  step(deltaMs = this.tickIntervalMs): void {
    const ctx = this.makeContext();
    for (const dev of Object.values(this.scene.devices)) {
      for (const b of this.registry.resolve(dev.behaviors)) {
        b.onTick?.(ctx, dev, deltaMs);
      }
      // Subtle low-margin background CRC accumulation during idle ticks
      for (const p of Object.values(dev.ports)) {
        if (p.opticalAlarm === 'low-margin' && p.linkState === 'up') {
          if (this.rng.chance(0.25)) {
            p.crcErrors++;
            p.ber = Number((1e-6 * (1 + this.rng.next() * 5)).toExponential(2));
          }
        }
      }
      this.refreshDeviceLeds(dev);
    }
    this.scheduler.step(deltaMs);
  }

  /** Advance real-time slice scaled by clock speed when running */
  advanceRealTime(realDeltaMs: number): void {
    if (!this.scheduler.isRunning()) return;
    const scaled = realDeltaMs * this.scheduler.getSpeed();
    this.step(scaled);
  }

  // ---- Event & Trace queries ----

  getEvents(filter?: SimEventFilter): SimEvent[] {
    if (!filter) return [...this.eventLog];
    return this.eventLog.filter((e) => {
      if (filter.kind && e.kind !== filter.kind) return false;
      if (filter.severity && e.severity !== filter.severity) return false;
      if (filter.deviceId && e.deviceId !== filter.deviceId) return false;
      if (filter.flowId && e.flowId !== filter.flowId) return false;
      if (filter.sinceMs !== undefined && e.simTimeMs < filter.sinceMs) return false;
      return true;
    });
  }

  getPacketTrace(flowId?: string): PacketTraceHop[] {
    if (!flowId) return [...this.packetTrace];
    return this.packetTrace.filter((h) => h.flowId === flowId || h.flowId === `${flowId}-reply`);
  }

  // ---- Phase SIM-1 Physical integration helpers ----

  /** Check whether serial/SSH console is available (device powered on & boot finished) */
  isConsoleReady(deviceId: string): boolean {
    const dev = this.scene.devices[deviceId];
    if (!dev) return false;
    return isConsoleAvailable(dev.category, dev.powerState === 'on', dev.runtime.uptimeMs);
  }

  /** Trigger short (<5s reboot) or long (>=5s factory reset) physical reset button */
  pressResetButton(deviceId: string, pressDurationSec: number): ResetButtonResult | null {
    const dev = this.scene.devices[deviceId];
    if (!dev) return null;
    const res = computeResetAction(dev.category, pressDurationSec, dev.modelRef);
    dev.runtime.uptimeMs = 0;
    if (res.clearsConfig) {
      dev.config.routes = [];
      dev.config.aclDenyPayload = [];
      dev.config.aclDenyDstIps = [];
    }
    this.emitEvent({
      kind: 'power',
      severity: res.clearsConfig ? 'warn' : 'info',
      deviceId: dev.id,
      message: `${dev.config.hostname}: reset button (${pressDurationSec}s) -> ${res.action}. ${res.note}`,
      source: res.source,
    });
    this.appendDeviceLog(dev, res.clearsConfig ? 'warn' : 'info', 'system', res.note);
    this.recomputeAllLinks();
    return res;
  }

  /** Compute live DDM/DOM telemetry for an optical port */
  getDeviceDdm(deviceId: string, portId: string, optic: OpticModuleSpec): DdmSnapshot | null {
    const dev = this.scene.devices[deviceId];
    const port = dev?.ports[portId];
    if (!dev || !port) return null;
    const rxDbm = port.rxPowerDbm?.value ?? -40;
    return computeDdmSnapshot(optic, rxDbm, dev.runtime.tempC);
  }

  /** Get physical LED bindings (boot stage + PSU/thermal + link/act/speed/PoE) */
  getPhysicalLedMap(deviceId: string): Record<string, SimDevice['runtime']['leds'][string]> {
    const dev = this.scene.devices[deviceId];
    if (!dev) return {};
    return derivePhysicalLedMap(dev);
  }

  /** Compute 3D cable glow state map for all links (consumed by Three.js renderers) */
  getCableGlowMap(): Record<string, CableGlowState> {
    const map: Record<string, CableGlowState> = {};
    for (const link of Object.values(this.scene.links)) {
      const devA = this.scene.devices[link.a.deviceId];
      const portA = devA?.ports[link.a.portId];
      map[link.id] = deriveCableGlowState({
        linkState: link.state,
        medium: link.medium,
        errorRate: link.errorRate,
        opticalAlarm: portA?.opticalAlarm,
        hasRecentTraffic: Boolean(portA && portA.txFrames + portA.rxFrames > 0),
      });
    }
    return map;
  }

  // ---- Snapshot / Restore ("break it and reset") ----

  serialize(): SerializedSimState {
    return deepClone({
      version: 1,
      scene: this.scene,
      simTimeMs: this.scheduler.getTimeMs(),
      tickCount: this.scheduler.getTickCount(),
      rngState: this.rng.getState(),
      eventSeq: this.eventSeq,
      eventLog: this.eventLog,
      packetTrace: this.packetTrace,
    });
  }

  deserialize(data: SerializedSimState): void {
    const copy = deepClone(data);
    this.scene = copy.scene;
    this.scheduler.clear();
    this.scheduler.setTimeAndTick(copy.simTimeMs, copy.tickCount);
    this.rng.setState(copy.rngState);
    this.eventSeq = copy.eventSeq;
    this.eventLog = copy.eventLog;
    this.packetTrace = copy.packetTrace;
    this.undoStack = [];
    this.redoStack = [];
    this.recomputeAllLinks();
  }

  saveJson(): string {
    return JSON.stringify(this.serialize());
  }

  loadJson(json: string): void {
    const parsed = JSON.parse(json) as SerializedSimState;
    if (!parsed || parsed.version !== 1 || !parsed.scene) {
      throw new Error('Invalid serialized simulation JSON');
    }
    this.deserialize(parsed);
  }

  saveSnapshot(name: string): void {
    this.snapshots.set(name, this.serialize());
  }

  restoreSnapshot(name: string): boolean {
    const snap = this.snapshots.get(name);
    if (!snap) return false;
    this.deserialize(snap);
    return true;
  }

  listSnapshots(): string[] {
    return [...this.snapshots.keys()];
  }

  reset(seed?: number): void {
    const nextSeed = seed ?? this.scene.seed;
    this.rng.reseed(nextSeed);
    this.scheduler.clear();
    this.scheduler.setTimeAndTick(0, 0);
    this.eventLog = [];
    this.packetTrace = [];
    this.eventSeq = 1;
    this.hopSeq = 1;
    this.logSeq = 1;
    this.undoStack = [];
    this.redoStack = [];
    this.scene = {
      version: 1,
      name: this.scene.name,
      seed: nextSeed,
      devices: {},
      links: {},
    };
  }

  /** Produce an immutable snapshot suitable for posting across Web Worker boundary */
  getSnapshot(): SimSnapshot {
    const links = Object.values(this.scene.links);
    let linksUp = 0;
    let linksDown = 0;
    let linksFlapping = 0;
    for (const l of links) {
      if (l.state === 'up') linksUp++;
      else if (l.state === 'flapping') linksFlapping++;
      else linksDown++;
    }
    let totalDrops = 0;
    let totalCrcErrors = 0;
    for (const d of Object.values(this.scene.devices)) {
      for (const p of Object.values(d.ports)) {
        totalDrops += p.drops;
        totalCrcErrors += p.crcErrors;
      }
    }

    return deepClone({
      scene: this.scene,
      clock: {
        running: this.scheduler.isRunning(),
        speed: this.scheduler.getSpeed(),
        simTimeMs: this.scheduler.getTimeMs(),
        tickCount: this.scheduler.getTickCount(),
        queuedEvents: this.scheduler.getQueuedCount(),
      },
      eventLog: this.eventLog.slice(-250),
      packetTrace: this.packetTrace.slice(-250),
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      snapshotCount: this.snapshots.size,
      stats: {
        deviceCount: Object.keys(this.scene.devices).length,
        linkCount: links.length,
        linksUp,
        linksDown,
        linksFlapping,
        totalDrops,
        totalCrcErrors,
      },
    });
  }
}
