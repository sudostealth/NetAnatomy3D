import type { PowerState, SimDevice, SimDeviceConfig, SimLink, SimLossItem } from './types';

export interface SimCommandTarget {
  putDevice(device: SimDevice): void;
  deleteDevice(deviceId: string): { device: SimDevice; detachedLinks: SimLink[] } | null;
  putLink(link: SimLink): void;
  deleteLink(linkId: string): SimLink | null;
  applyDevicePower(deviceId: string, state: PowerState): PowerState | null;
  applyDeviceConfig(deviceId: string, config: SimDeviceConfig): SimDeviceConfig | null;
  applyLinkState(linkId: string, state: SimLink['state']): SimLink['state'] | null;
  putLossItem(linkId: string, item: SimLossItem): boolean;
  deleteLossItem(linkId: string, lossId: string): SimLossItem | null;
}

export interface SimCommand {
  label: string;
  execute(target: SimCommandTarget): void;
  undo(target: SimCommandTarget): void;
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export class AddDeviceCommand implements SimCommand {
  readonly label: string;
  private snapshot: SimDevice;

  constructor(device: SimDevice) {
    this.snapshot = clone(device);
    this.label = `Add device ${device.config.hostname}`;
  }

  execute(target: SimCommandTarget): void {
    target.putDevice(clone(this.snapshot));
  }

  undo(target: SimCommandTarget): void {
    target.deleteDevice(this.snapshot.id);
  }
}

export class RemoveDeviceCommand implements SimCommand {
  readonly label: string;
  private removed: { device: SimDevice; detachedLinks: SimLink[] } | null = null;

  constructor(private deviceId: string) {
    this.label = `Remove device ${deviceId}`;
  }

  execute(target: SimCommandTarget): void {
    this.removed = target.deleteDevice(this.deviceId);
  }

  undo(target: SimCommandTarget): void {
    if (!this.removed) return;
    target.putDevice(clone(this.removed.device));
    for (const l of this.removed.detachedLinks) target.putLink(clone(l));
  }
}

export class AddLinkCommand implements SimCommand {
  readonly label: string;
  private snapshot: SimLink;

  constructor(link: SimLink) {
    this.snapshot = clone(link);
    this.label = `Add link ${link.label ?? link.id}`;
  }

  execute(target: SimCommandTarget): void {
    target.putLink(clone(this.snapshot));
  }

  undo(target: SimCommandTarget): void {
    target.deleteLink(this.snapshot.id);
  }
}

export class RemoveLinkCommand implements SimCommand {
  readonly label: string;
  private removed: SimLink | null = null;

  constructor(private linkId: string) {
    this.label = `Remove link ${linkId}`;
  }

  execute(target: SimCommandTarget): void {
    this.removed = target.deleteLink(this.linkId);
  }

  undo(target: SimCommandTarget): void {
    if (!this.removed) return;
    target.putLink(clone(this.removed));
  }
}

export class SetDevicePowerCommand implements SimCommand {
  readonly label: string;
  private prevState: PowerState | null = null;

  constructor(
    private deviceId: string,
    private nextState: PowerState,
  ) {
    this.label = `Set power ${deviceId} -> ${nextState}`;
  }

  execute(target: SimCommandTarget): void {
    this.prevState = target.applyDevicePower(this.deviceId, this.nextState);
  }

  undo(target: SimCommandTarget): void {
    if (this.prevState) target.applyDevicePower(this.deviceId, this.prevState);
  }
}

export class UpdateDeviceConfigCommand implements SimCommand {
  readonly label: string;
  private prevConfig: SimDeviceConfig | null = null;
  private nextSnapshot: SimDeviceConfig;

  constructor(
    private deviceId: string,
    nextConfig: SimDeviceConfig,
  ) {
    this.nextSnapshot = clone(nextConfig);
    this.label = `Update config ${deviceId}`;
  }

  execute(target: SimCommandTarget): void {
    this.prevConfig = target.applyDeviceConfig(this.deviceId, clone(this.nextSnapshot));
  }

  undo(target: SimCommandTarget): void {
    if (this.prevConfig) target.applyDeviceConfig(this.deviceId, clone(this.prevConfig));
  }
}

export class SetLinkStateCommand implements SimCommand {
  readonly label: string;
  private prevState: SimLink['state'] | null = null;

  constructor(
    private linkId: string,
    private nextState: SimLink['state'],
  ) {
    this.label = `Set link ${linkId} -> ${nextState}`;
  }

  execute(target: SimCommandTarget): void {
    this.prevState = target.applyLinkState(this.linkId, this.nextState);
  }

  undo(target: SimCommandTarget): void {
    if (this.prevState) target.applyLinkState(this.linkId, this.prevState);
  }
}

export class InjectLossCommand implements SimCommand {
  readonly label: string;
  private itemSnapshot: SimLossItem;

  constructor(
    private linkId: string,
    item: SimLossItem,
  ) {
    this.itemSnapshot = clone(item);
    this.label = `Inject ${item.lossDb} dB loss (${item.label})`;
  }

  execute(target: SimCommandTarget): void {
    target.putLossItem(this.linkId, clone(this.itemSnapshot));
  }

  undo(target: SimCommandTarget): void {
    target.deleteLossItem(this.linkId, this.itemSnapshot.id);
  }
}
