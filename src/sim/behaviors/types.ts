import type { DeviceCategory } from '../../data/schemas';
import type { SeededRng } from '../rng';
import type {
  CommandResult,
  PacketTraceHop,
  PowerState,
  SimDevice,
  SimDeviceConfig,
  SimEvent,
  SimFrame,
  SimLedState,
} from '../types';

export interface BehaviorContext {
  simTimeMs: number;
  rng: SeededRng;
  emitEvent: (ev: Omit<SimEvent, 'seq' | 'simTimeMs'>) => void;
  appendDeviceLog: (
    device: SimDevice,
    severity: 'info' | 'warn' | 'error' | 'debug',
    facility: string,
    message: string,
  ) => void;
  recordHop: (hop: Omit<PacketTraceHop, 'seq' | 'simTimeMs'>) => void;
  forwardFrame: (deviceId: string, outPortId: string, frame: SimFrame) => void;
  scheduleIn: (delayMs: number, label: string, run: () => void) => number;
  getDevice: (deviceId: string) => SimDevice | undefined;
  /** Maximum hop/repeat count per flowId on a single device before loop-guard drops it */
  maxFlowVisitsPerDevice: number;
}

export interface DeviceBehavior {
  id: string;
  categories: DeviceCategory[];
  onPower?: (ctx: BehaviorContext, device: SimDevice, nextState: PowerState) => void;
  onTick?: (ctx: BehaviorContext, device: SimDevice, deltaMs: number) => void;
  onFrame?: (
    ctx: BehaviorContext,
    device: SimDevice,
    inPortId: string,
    frame: SimFrame,
  ) => boolean | void;
  onConfigChange?: (
    ctx: BehaviorContext,
    device: SimDevice,
    prevConfig: SimDeviceConfig,
    nextConfig: SimDeviceConfig,
  ) => void;
  onCommand?: (
    ctx: BehaviorContext,
    device: SimDevice,
    command: string,
  ) => CommandResult | null;
  ledMap?: (device: SimDevice) => Record<string, SimLedState>;
}
