import type { BehaviorContext } from './types';
import type { CommandResult, SimDevice, SimFrame, SimLedState } from '../types';

export function isBroadcastMac(mac: string): boolean {
  return mac.toLowerCase() === 'ff:ff:ff:ff:ff:ff';
}

/** Learn source MAC address on ingress port for L2 switching */
export function learnMac(
  device: SimDevice,
  inPortId: string,
  frame: SimFrame,
  simTimeMs: number,
): void {
  if (!frame.l2.srcMac || isBroadcastMac(frame.l2.srcMac)) return;
  const vlan = frame.l2.vlan[0] ?? device.ports[inPortId]?.vlanPvid ?? 1;
  device.runtime.macTable[frame.l2.srcMac.toLowerCase()] = {
    portId: inPortId,
    vlan,
    learnedAtMs: simTimeMs,
  };
}

/** Learn ARP IP->MAC mapping when an ARP or L3 IP packet arrives */
export function learnArp(
  device: SimDevice,
  inPortId: string,
  frame: SimFrame,
  simTimeMs: number,
): void {
  if (!frame.l3?.src) return;
  device.runtime.arpTable[frame.l3.src] = {
    mac: frame.l2.srcMac,
    portId: inPortId,
    learnedAtMs: simTimeMs,
  };
}

/** Check whether a frame matches one of this device's own MACs */
export function isLocalMac(device: SimDevice, mac: string): boolean {
  const lower = mac.toLowerCase();
  return Object.values(device.ports).some((p) => p.mac.toLowerCase() === lower);
}

/** Check whether a frame's L3 destination matches this device's management IP or any port IP */
export function isLocalIp(device: SimDevice, ip: string): boolean {
  if (device.config.mgmtIp === ip) return true;
  return Object.values(device.ports).some((p) => p.ip === ip);
}

/** Enforce loop protection per (flowId) on a single device */
export function checkLoopGuard(
  ctx: BehaviorContext,
  device: SimDevice,
  inPortId: string,
  frame: SimFrame,
): boolean {
  const count = (device.runtime.seenFlows[frame.flowId] ?? 0) + 1;
  device.runtime.seenFlows[frame.flowId] = count;
  // Cap map size softly so long simulations stay bounded
  const keys = Object.keys(device.runtime.seenFlows);
  if (keys.length > 512) {
    delete device.runtime.seenFlows[keys[0]];
  }
  if (count > ctx.maxFlowVisitsPerDevice) {
    const port = device.ports[inPortId];
    if (port) port.drops++;
    ctx.recordHop({
      flowId: frame.flowId,
      deviceId: device.id,
      hostname: device.config.hostname,
      inPortId,
      action: 'loop-drop',
      reason: `Forwarding loop detected (${count} visits on ${device.config.hostname})`,
      ttl: frame.l3?.ttl,
      payloadKind: frame.payloadKind,
      source: 'simulated',
    });
    ctx.emitEvent({
      kind: 'loop-guard',
      severity: 'warn',
      deviceId: device.id,
      portId: inPortId,
      flowId: frame.flowId,
      message: `Loop guard dropped ${frame.payloadKind} flow=${frame.flowId} on ${device.config.hostname}`,
      source: 'simulated',
    });
    ctx.appendDeviceLog(
      device,
      'warn',
      'loop-guard',
      `Dropped looped flow ${frame.flowId} on ${inPortId} (${count} visits)`,
    );
    return false;
  }
  return true;
}

/** Shared ICMP echo reply handler when destination IP is local */
export function handleLocalIcmpEcho(
  ctx: BehaviorContext,
  device: SimDevice,
  inPortId: string,
  frame: SimFrame,
): boolean {
  if (frame.payloadKind !== 'icmp' || !frame.l3 || !isLocalIp(device, frame.l3.dst)) {
    return false;
  }
  if (frame.l4?.icmpType === 'echo-reply') {
    ctx.recordHop({
      flowId: frame.flowId,
      deviceId: device.id,
      hostname: device.config.hostname,
      inPortId,
      action: 'deliver',
      reason: `ICMP echo-reply received from ${frame.l3.src}`,
      ttl: frame.l3.ttl,
      payloadKind: 'icmp',
      source: 'simulated',
    });
    ctx.emitEvent({
      kind: 'frame-deliver',
      severity: 'info',
      deviceId: device.id,
      portId: inPortId,
      flowId: frame.flowId,
      message: `${device.config.hostname}: ICMP reply from ${frame.l3.src} seq=${frame.l4?.seq ?? 0}`,
      source: 'simulated',
    });
    ctx.appendDeviceLog(
      device,
      'info',
      'icmp',
      `Reply from ${frame.l3.src}: seq=${frame.l4?.seq ?? 0} ttl=${frame.l3.ttl}`,
    );
    return true;
  }

  // Originate ICMP echo-reply back out the ingress port
  const localPort = device.ports[inPortId];
  if (!localPort) return false;

  ctx.recordHop({
    flowId: frame.flowId,
    deviceId: device.id,
    hostname: device.config.hostname,
    inPortId,
    outPortId: inPortId,
    action: 'deliver',
    reason: `ICMP echo-request delivered to ${frame.l3.dst}; replying`,
    ttl: frame.l3.ttl,
    payloadKind: 'icmp',
    source: 'simulated',
  });

  const reply: SimFrame = {
    l2: {
      srcMac: localPort.mac,
      dstMac: frame.l2.srcMac,
      vlan: [...frame.l2.vlan],
      etherType: '0x0800',
    },
    l3: {
      src: frame.l3.dst,
      dst: frame.l3.src,
      proto: 'icmp',
      ttl: 64,
    },
    l4: {
      icmpType: 'echo-reply',
      seq: frame.l4?.seq ?? 1,
    },
    payloadKind: 'icmp',
    sizeBytes: frame.sizeBytes,
    flowId: `${frame.flowId}-reply`,
  };
  ctx.forwardFrame(device.id, inPortId, reply);
  return true;
}

/** Shared CLI command handler: /log print, show logging, show mac, show interfaces */
export function handleCommonCommands(
  ctx: BehaviorContext,
  device: SimDevice,
  rawCmd: string,
): CommandResult | null {
  const cmd = rawCmd.trim();
  const lower = cmd.toLowerCase();

  if (lower === '/log print' || lower === 'show logging' || lower === 'display logbuffer') {
    const lines = device.runtime.logs.map(
      (l) =>
        `[${(l.simTimeMs / 1000).toFixed(2)}s] ${l.severity.toUpperCase()} ${l.facility}: ${l.message}`,
    );
    return {
      ok: true,
      output: lines.length > 0 ? lines : ['(log buffer empty)'],
      source: 'simulated',
    };
  }

  if (lower === 'show mac' || lower === '/interface bridge host print') {
    const rows = Object.entries(device.runtime.macTable).map(
      ([mac, e]) => `${mac}  vlan=${e.vlan}  port=${e.portId}`,
    );
    return {
      ok: true,
      output: rows.length > 0 ? rows : ['(MAC table empty)'],
      source: 'simulated',
    };
  }

  if (lower === 'show interfaces' || lower === '/interface print') {
    const rows = Object.values(device.ports).map(
      (p) =>
        `${p.id.padEnd(12)} ${p.linkState.toUpperCase().padEnd(8)} ${p.speedGbps}G  rx=${p.rxFrames} tx=${p.txFrames} crc=${p.crcErrors}${p.rxPowerDbm ? ` rx=${p.rxPowerDbm.value}dBm` : ''}`,
    );
    return { ok: true, output: rows, source: 'simulated' };
  }

  if (lower.startsWith('ping ')) {
    const dstIp = cmd.slice(5).trim();
    const outPort = Object.values(device.ports).find((p) => p.linkState === 'up' && !p.passive);
    if (!outPort) {
      return {
        ok: false,
        output: [`PING ${dstIp}: no link-up interface on ${device.config.hostname}`],
        source: 'simulated',
      };
    }
    const srcIp = outPort.ip ?? device.config.mgmtIp ?? '10.0.0.1';
    const flowId = `ping-${device.id}-${Math.floor(ctx.simTimeMs)}-${ctx.rng.int(100, 999)}`;
    const frame: SimFrame = {
      l2: {
        srcMac: outPort.mac,
        dstMac: 'ff:ff:ff:ff:ff:ff',
        vlan: outPort.vlanPvid ? [outPort.vlanPvid] : [],
        etherType: '0x0800',
      },
      l3: {
        src: srcIp,
        dst: dstIp,
        proto: 'icmp',
        ttl: 64,
      },
      l4: {
        icmpType: 'echo-request',
        seq: 1,
      },
      payloadKind: 'icmp',
      sizeBytes: 64,
      flowId,
    };
    ctx.recordHop({
      flowId,
      deviceId: device.id,
      hostname: device.config.hostname,
      outPortId: outPort.id,
      action: 'originate',
      reason: `ICMP echo-request sent to ${dstIp}`,
      ttl: 64,
      payloadKind: 'icmp',
      source: 'simulated',
    });
    ctx.appendDeviceLog(device, 'info', 'icmp', `Sending echo-request to ${dstIp} via ${outPort.id}`);
    ctx.forwardFrame(device.id, outPort.id, frame);
    return {
      ok: true,
      output: [`PING ${dstIp} (${srcIp}) via ${outPort.id} flow=${flowId}`],
      source: 'simulated',
    };
  }

  return null;
}

/** Shared default LED map generator reflecting power, link state, and optical alarms */
export function buildDefaultLedMap(device: SimDevice): Record<string, SimLedState> {
  const leds: Record<string, SimLedState> = {};
  if (device.powerState !== 'on') {
    leds.pwr = { color: 'off', reason: 'Powered off' };
    return leds;
  }
  leds.pwr = { color: 'green', blink: 'solid', reason: 'Power OK' };

  for (const p of Object.values(device.ports)) {
    if (p.opticalAlarm === 'los') {
      leds[`port:${p.id}`] = { color: 'red', blink: 'fast', reason: 'Optical LOS' };
    } else if (p.opticalAlarm === 'overload') {
      leds[`port:${p.id}`] = { color: 'red', blink: 'slow', reason: 'Optical overload' };
    } else if (p.opticalAlarm === 'low-margin') {
      leds[`port:${p.id}`] = { color: 'amber', blink: 'slow', reason: 'Low optical margin' };
    } else if (p.linkState === 'up') {
      leds[`port:${p.id}`] = { color: 'green', blink: 'solid', reason: `Link up ${p.speedGbps}G` };
    } else if (p.linkState === 'flapping') {
      leds[`port:${p.id}`] = { color: 'amber', blink: 'fast', reason: 'Link flapping' };
    } else {
      leds[`port:${p.id}`] = { color: 'off', reason: 'Link down' };
    }
  }
  return leds;
}
