import type { BehaviorContext, DeviceBehavior } from './types';
import {
  buildDefaultLedMap,
  checkLoopGuard,
  handleCommonCommands,
  handleLocalIcmpEcho,
  isBroadcastMac,
  learnArp,
  learnMac,
} from './common';
import type { BehaviorRegistry } from './registry';
import type { SimDevice, SimFrame, SimLedState } from '../types';

/** Flood frame to every link-up port except ingress (respecting optional VLAN tag) */
function floodFrame(
  ctx: BehaviorContext,
  device: SimDevice,
  inPortId: string,
  frame: SimFrame,
): void {
  const frameVlan = frame.l2.vlan[0];
  let forwarded = 0;
  for (const p of Object.values(device.ports)) {
    if (p.id === inPortId || p.linkState !== 'up') continue;
    if (frameVlan !== undefined && p.taggedVlans && p.taggedVlans.length > 0) {
      if (!p.taggedVlans.includes(frameVlan) && p.vlanPvid !== frameVlan) continue;
    }
    forwarded++;
    ctx.recordHop({
      flowId: frame.flowId,
      deviceId: device.id,
      hostname: device.config.hostname,
      inPortId,
      outPortId: p.id,
      action: 'flood',
      reason: `Flooded ${frame.payloadKind} to ${p.id}`,
      ttl: frame.l3?.ttl,
      payloadKind: frame.payloadKind,
      source: 'simulated',
    });
    ctx.forwardFrame(device.id, p.id, frame);
  }
  if (forwarded === 0) {
    ctx.recordHop({
      flowId: frame.flowId,
      deviceId: device.id,
      hostname: device.config.hostname,
      inPortId,
      action: 'drop',
      reason: 'No eligible egress ports up',
      ttl: frame.l3?.ttl,
      payloadKind: frame.payloadKind,
      source: 'simulated',
    });
  }
}

/** 1. L2 Switch / Bridge / Hub-Repeater behavior */
const l2SwitchBehavior: DeviceBehavior = {
  id: 'l2-switch',
  categories: ['switch', 'hub-repeater-bridge'],
  onPower(ctx, device, nextState) {
    ctx.appendDeviceLog(
      device,
      'info',
      'system',
      nextState === 'on' ? 'Switch powered on, initializing bridge table' : `Power state -> ${nextState}`,
    );
    if (nextState !== 'on') device.runtime.macTable = {};
  },
  onTick(_ctx, device, deltaMs) {
    if (device.powerState !== 'on') return;
    device.runtime.uptimeMs += deltaMs;
  },
  onFrame(ctx, device, inPortId, frame) {
    if (device.powerState !== 'on') return false;
    if (!checkLoopGuard(ctx, device, inPortId, frame)) return false;

    learnMac(device, inPortId, frame, ctx.simTimeMs);
    learnArp(device, inPortId, frame, ctx.simTimeMs);

    if (handleLocalIcmpEcho(ctx, device, inPortId, frame)) return true;

    const dstMac = frame.l2.dstMac.toLowerCase();
    // Legacy hub always floods every port
    if (device.category === 'hub-repeater-bridge' || isBroadcastMac(dstMac)) {
      floodFrame(ctx, device, inPortId, frame);
      return true;
    }

    const learned = device.runtime.macTable[dstMac];
    if (learned && learned.portId !== inPortId && device.ports[learned.portId]?.linkState === 'up') {
      ctx.recordHop({
        flowId: frame.flowId,
        deviceId: device.id,
        hostname: device.config.hostname,
        inPortId,
        outPortId: learned.portId,
        action: 'forward',
        reason: `L2 MAC hit (${dstMac} -> ${learned.portId})`,
        ttl: frame.l3?.ttl,
        payloadKind: frame.payloadKind,
        source: 'simulated',
      });
      ctx.forwardFrame(device.id, learned.portId, frame);
      return true;
    }

    floodFrame(ctx, device, inPortId, frame);
    return true;
  },
  onCommand: handleCommonCommands,
  ledMap: buildDefaultLedMap,
};

/** 2. L3 Router / BRAS / SDN Controller / Load Balancer behavior */
const l3RouterBehavior: DeviceBehavior = {
  id: 'l3-router',
  categories: ['router', 'bras', 'sdn-controller', 'load-balancer'],
  onPower(ctx, device, nextState) {
    ctx.appendDeviceLog(
      device,
      'info',
      'system',
      nextState === 'on' ? 'Router booted; forwarding plane active' : `Power state -> ${nextState}`,
    );
  },
  onTick(ctx, device, deltaMs) {
    if (device.powerState !== 'on') return;
    device.runtime.uptimeMs += deltaMs;

    // Periodic BGP keepalive / OSPF hello every 10s simulated
    if (device.runtime.uptimeMs % 10000 < deltaMs) {
      const firstUp = Object.values(device.ports).find((p) => p.linkState === 'up');
      if (firstUp && device.config.ospfEnabled) {
        ctx.forwardFrame(device.id, firstUp.id, {
          l2: { srcMac: firstUp.mac, dstMac: '01:00:5e:00:00:05', vlan: [], etherType: '0x0800' },
          l3: { src: firstUp.ip ?? device.config.mgmtIp ?? '10.0.0.1', dst: '224.0.0.5', proto: 'ospf', ttl: 1 },
          payloadKind: 'ospf-hello',
          sizeBytes: 84,
          flowId: `ospf-${device.id}-${ctx.simTimeMs}`,
        });
      }
      if (firstUp && device.config.bgpEnabled) {
        ctx.forwardFrame(device.id, firstUp.id, {
          l2: { srcMac: firstUp.mac, dstMac: 'ff:ff:ff:ff:ff:ff', vlan: [], etherType: '0x0800' },
          l3: { src: firstUp.ip ?? device.config.mgmtIp ?? '10.0.0.1', dst: '10.0.0.2', proto: 'bgp', ttl: 1 },
          payloadKind: 'bgp-keepalive',
          sizeBytes: 64,
          flowId: `bgp-${device.id}-${ctx.simTimeMs}`,
        });
      }
    }
  },
  onFrame(ctx, device, inPortId, frame) {
    if (device.powerState !== 'on') return false;
    if (!checkLoopGuard(ctx, device, inPortId, frame)) return false;

    learnMac(device, inPortId, frame, ctx.simTimeMs);
    learnArp(device, inPortId, frame, ctx.simTimeMs);

    if (handleLocalIcmpEcho(ctx, device, inPortId, frame)) return true;

    // Control plane keepalives terminate locally
    if (frame.payloadKind === 'ospf-hello' || frame.payloadKind === 'bgp-keepalive') {
      ctx.recordHop({
        flowId: frame.flowId,
        deviceId: device.id,
        hostname: device.config.hostname,
        inPortId,
        action: 'deliver',
        reason: `Control plane ${frame.payloadKind} processed`,
        ttl: frame.l3?.ttl,
        payloadKind: frame.payloadKind,
        source: 'simulated',
      });
      return true;
    }

    // L3 TTL decrement check
    if (frame.l3) {
      const nextTtl = frame.l3.ttl - 1;
      if (nextTtl <= 0) {
        const port = device.ports[inPortId];
        if (port) port.drops++;
        ctx.recordHop({
          flowId: frame.flowId,
          deviceId: device.id,
          hostname: device.config.hostname,
          inPortId,
          action: 'drop',
          reason: 'TTL expired (0)',
          ttl: 0,
          payloadKind: frame.payloadKind,
          source: 'simulated',
        });
        ctx.emitEvent({
          kind: 'frame-drop',
          severity: 'warn',
          deviceId: device.id,
          portId: inPortId,
          flowId: frame.flowId,
          message: `${device.config.hostname}: TTL expired on flow=${frame.flowId}`,
          source: 'simulated',
        });
        return false;
      }

      const forwarded: SimFrame = {
        ...frame,
        l3: { ...frame.l3, ttl: nextTtl },
      };

      // Simple route prefix match
      const route = (device.config.routes ?? []).find((r) => {
        const prefixNet = r.prefix.split('/')[0];
        if (r.prefix === '0.0.0.0/0') return true;
        return forwarded.l3!.dst.startsWith(prefixNet.split('.').slice(0, 3).join('.'));
      });
      if (route && device.ports[route.outPortId]?.linkState === 'up') {
        const outP = device.ports[route.outPortId];
        ctx.recordHop({
          flowId: frame.flowId,
          deviceId: device.id,
          hostname: device.config.hostname,
          inPortId,
          outPortId: route.outPortId,
          action: 'forward',
          reason: `L3 route ${route.prefix} via ${route.outPortId} (TTL ${nextTtl})`,
          ttl: nextTtl,
          payloadKind: frame.payloadKind,
          source: 'simulated',
        });
        ctx.forwardFrame(device.id, route.outPortId, {
          ...forwarded,
          l2: { ...forwarded.l2, srcMac: outP.mac },
        });
        return true;
      }

      // Direct fallback to another up port
      const nextUp = Object.values(device.ports).find(
        (p) => p.id !== inPortId && p.linkState === 'up',
      );
      if (nextUp) {
        ctx.recordHop({
          flowId: frame.flowId,
          deviceId: device.id,
          hostname: device.config.hostname,
          inPortId,
          outPortId: nextUp.id,
          action: 'forward',
          reason: `L3 forward via ${nextUp.id} (TTL ${nextTtl})`,
          ttl: nextTtl,
          payloadKind: frame.payloadKind,
          source: 'simulated',
        });
        ctx.forwardFrame(device.id, nextUp.id, {
          ...forwarded,
          l2: { ...forwarded.l2, srcMac: nextUp.mac },
        });
        return true;
      }
    }

    floodFrame(ctx, device, inPortId, frame);
    return true;
  },
  onCommand: handleCommonCommands,
  ledMap: buildDefaultLedMap,
};

/** 3. Firewall / security appliance behavior (ACL enforcement before forwarding) */
const firewallBehavior: DeviceBehavior = {
  id: 'firewall-acl',
  categories: ['firewall'],
  onPower: l3RouterBehavior.onPower,
  onTick: l3RouterBehavior.onTick,
  onFrame(ctx, device, inPortId, frame) {
    if (device.powerState !== 'on') return false;
    const denyPayload = device.config.aclDenyPayload ?? [];
    const denyIps = device.config.aclDenyDstIps ?? [];
    if (
      denyPayload.includes(frame.payloadKind) ||
      (frame.l3 && denyIps.includes(frame.l3.dst))
    ) {
      const port = device.ports[inPortId];
      if (port) port.drops++;
      ctx.recordHop({
        flowId: frame.flowId,
        deviceId: device.id,
        hostname: device.config.hostname,
        inPortId,
        action: 'drop',
        reason: `Firewall ACL denied ${frame.payloadKind}`,
        ttl: frame.l3?.ttl,
        payloadKind: frame.payloadKind,
        source: 'simulated',
      });
      ctx.appendDeviceLog(
        device,
        'warn',
        'firewall',
        `ACL drop ${frame.payloadKind} ${frame.l3?.src ?? ''}->${frame.l3?.dst ?? ''}`,
      );
      return false;
    }
    return l3RouterBehavior.onFrame!(ctx, device, inPortId, frame);
  },
  onCommand: handleCommonCommands,
  ledMap: buildDefaultLedMap,
};

/** 4. OLT (GPON/EPON) behavior with PLOAM/MPCP ranging & LOS alarm tracking */
const oltBehavior: DeviceBehavior = {
  id: 'pon-olt',
  categories: ['olt'],
  onPower(ctx, device, nextState) {
    ctx.appendDeviceLog(
      device,
      'info',
      'pon',
      nextState === 'on' ? 'OLT active; PON laser TX enabled' : 'OLT powered down',
    );
  },
  onTick(ctx, device, deltaMs) {
    if (device.powerState !== 'on') return;
    device.runtime.uptimeMs += deltaMs;
    if (device.runtime.uptimeMs % 5000 < deltaMs) {
      for (const p of Object.values(device.ports)) {
        if (p.linkState === 'up' && (p.medium === 'smf' || p.type === 'PON')) {
          ctx.forwardFrame(device.id, p.id, {
            l2: { srcMac: p.mac, dstMac: 'ff:ff:ff:ff:ff:ff', vlan: [], etherType: '0x88b5' },
            payloadKind: device.modelRef.toLowerCase().includes('epon') ? 'epon-mpcp' : 'olt-ploam',
            sizeBytes: 64,
            flowId: `pon-${device.id}-${p.id}-${ctx.simTimeMs}`,
          });
        }
      }
    }
  },
  onFrame(ctx, device, inPortId, frame) {
    if (device.powerState !== 'on') return false;
    if (!checkLoopGuard(ctx, device, inPortId, frame)) return false;
    learnMac(device, inPortId, frame, ctx.simTimeMs);
    if (handleLocalIcmpEcho(ctx, device, inPortId, frame)) return true;

    if (frame.payloadKind === 'olt-ploam' || frame.payloadKind === 'epon-mpcp') {
      ctx.appendDeviceLog(device, 'info', 'pon', `Received ${frame.payloadKind} on ${inPortId}`);
      ctx.recordHop({
        flowId: frame.flowId,
        deviceId: device.id,
        hostname: device.config.hostname,
        inPortId,
        action: 'deliver',
        reason: `PON control ${frame.payloadKind} acknowledged`,
        payloadKind: frame.payloadKind,
        source: 'simulated',
      });
      return true;
    }

    floodFrame(ctx, device, inPortId, frame);
    return true;
  },
  onCommand: handleCommonCommands,
  ledMap: buildDefaultLedMap,
};

/** 5. ONU / Modem / CPE behavior with optical LOS/PON status LEDs */
const onuBehavior: DeviceBehavior = {
  id: 'pon-onu',
  categories: ['onu', 'modem'],
  onPower(ctx, device, nextState) {
    device.runtime.onuRegistered = false;
    ctx.appendDeviceLog(
      device,
      'info',
      'pon',
      nextState === 'on' ? 'ONU booting; awaiting OLT optical signal' : 'ONU powered off',
    );
  },
  onTick(_ctx, device, deltaMs) {
    if (device.powerState !== 'on') {
      device.runtime.onuRegistered = false;
      return;
    }
    device.runtime.uptimeMs += deltaMs;
    const ponPort = Object.values(device.ports).find(
      (p) => p.medium === 'smf' || p.type === 'PON' || p.type === 'SC/APC' || p.type === 'SC/UPC',
    );
    device.runtime.onuRegistered = Boolean(
      ponPort && ponPort.linkState === 'up' && ponPort.opticalAlarm !== 'los',
    );
  },
  onFrame(ctx, device, inPortId, frame) {
    if (device.powerState !== 'on') return false;
    if (!checkLoopGuard(ctx, device, inPortId, frame)) return false;
    if (frame.payloadKind === 'olt-ploam' || frame.payloadKind === 'epon-mpcp') {
      device.runtime.onuRegistered = true;
      ctx.recordHop({
        flowId: frame.flowId,
        deviceId: device.id,
        hostname: device.config.hostname,
        inPortId,
        action: 'deliver',
        reason: 'ONU registered via optical control frame',
        payloadKind: frame.payloadKind,
        source: 'simulated',
      });
      return true;
    }
    if (handleLocalIcmpEcho(ctx, device, inPortId, frame)) return true;
    floodFrame(ctx, device, inPortId, frame);
    return true;
  },
  onCommand: handleCommonCommands,
  ledMap(device) {
    const leds: Record<string, SimLedState> = buildDefaultLedMap(device);
    if (device.powerState !== 'on') {
      leds.pon = { color: 'off' };
      leds.los = { color: 'off' };
      return leds;
    }
    const ponPort = Object.values(device.ports).find(
      (p) => p.medium === 'smf' || p.type === 'PON' || p.type === 'SC/APC' || p.type === 'SC/UPC',
    );
    if (ponPort?.opticalAlarm === 'los' || ponPort?.opticalAlarm === 'overload') {
      leds.los = { color: 'red', blink: 'fast', reason: ponPort.opticalAlarm.toUpperCase() };
      leds.pon = { color: 'off', reason: 'Unregistered' };
    } else if (device.runtime.onuRegistered) {
      leds.pon = { color: 'green', blink: 'solid', reason: 'Registered' };
      leds.los = { color: 'off' };
    } else {
      leds.pon = { color: 'green', blink: 'slow', reason: 'Ranging' };
      leds.los = { color: 'off' };
    }
    return leds;
  },
};

/** 6. Passive fiber/copper pass-through (ODF, patch panels, splitters, attenuators, WDM, closures) */
const passiveBehavior: DeviceBehavior = {
  id: 'passive-passthrough',
  categories: [
    'odf',
    'patch-panel',
    'splitter',
    'attenuator',
    'wdm',
    'splice-closure',
    'fdb-box',
    'coax-splitter',
    'cable-management',
  ],
  onFrame(ctx, device, inPortId, frame) {
    if (!checkLoopGuard(ctx, device, inPortId, frame)) return false;
    const inPort = device.ports[inPortId];
    const targetPortId = inPort?.internalPeerPortId;
    if (targetPortId && device.ports[targetPortId]?.linkState === 'up') {
      ctx.recordHop({
        flowId: frame.flowId,
        deviceId: device.id,
        hostname: device.config.hostname,
        inPortId,
        outPortId: targetPortId,
        action: 'passive-pass',
        reason: `Passive pass-through ${inPortId} -> ${targetPortId}`,
        ttl: frame.l3?.ttl,
        payloadKind: frame.payloadKind,
        source: 'simulated',
      });
      ctx.forwardFrame(device.id, targetPortId, frame);
      return true;
    }
    // Otherwise pass to all other up ports (e.g. splitter fan-out)
    for (const p of Object.values(device.ports)) {
      if (p.id === inPortId || p.linkState !== 'up') continue;
      ctx.recordHop({
        flowId: frame.flowId,
        deviceId: device.id,
        hostname: device.config.hostname,
        inPortId,
        outPortId: p.id,
        action: 'passive-pass',
        reason: `Passive fan-out ${inPortId} -> ${p.id}`,
        ttl: frame.l3?.ttl,
        payloadKind: frame.payloadKind,
        source: 'simulated',
      });
      ctx.forwardFrame(device.id, p.id, frame);
    }
    return true;
  },
  ledMap: () => ({}),
};

/** 7. Generic host / server / AP / media-converter / infrastructure fallback */
const genericHostBehavior: DeviceBehavior = {
  id: 'generic-host',
  categories: [
    'server-appliance',
    'access-point',
    'media-converter',
    'wlc',
    'iot-gateway',
    'test-instrument',
    'rack',
    'pdu',
    'ups',
    'fan-tray',
    'calibration',
  ],
  onPower(ctx, device, nextState) {
    ctx.appendDeviceLog(device, 'info', 'system', `Power state changed to ${nextState}`);
  },
  onTick(_ctx, device, deltaMs) {
    if (device.powerState !== 'on') return;
    device.runtime.uptimeMs += deltaMs;
  },
  onFrame(ctx, device, inPortId, frame) {
    if (device.powerState !== 'on') return false;
    if (!checkLoopGuard(ctx, device, inPortId, frame)) return false;
    learnArp(device, inPortId, frame, ctx.simTimeMs);
    if (handleLocalIcmpEcho(ctx, device, inPortId, frame)) return true;
    if (device.category === 'media-converter') {
      floodFrame(ctx, device, inPortId, frame);
      return true;
    }
    ctx.recordHop({
      flowId: frame.flowId,
      deviceId: device.id,
      hostname: device.config.hostname,
      inPortId,
      action: 'deliver',
      reason: `Delivered ${frame.payloadKind} to host stack`,
      ttl: frame.l3?.ttl,
      payloadKind: frame.payloadKind,
      source: 'simulated',
    });
    return true;
  },
  onCommand: handleCommonCommands,
  ledMap: buildDefaultLedMap,
};

export function registerBuiltinBehaviors(registry: BehaviorRegistry): void {
  registry.register(l2SwitchBehavior);
  registry.register(l3RouterBehavior);
  registry.register(firewallBehavior);
  registry.register(oltBehavior);
  registry.register(onuBehavior);
  registry.register(passiveBehavior);
  registry.register(genericHostBehavior);
}
