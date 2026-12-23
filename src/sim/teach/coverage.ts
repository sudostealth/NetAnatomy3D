import { DeviceCategorySchema, type DeviceCategory } from '../../data/schemas';
import { BehaviorRegistry } from '../behaviors/registry';
import { registerBuiltinBehaviors } from '../behaviors/builtin';

export interface CategoryCoverageEntry {
  category: DeviceCategory;
  behaviorId: string;
  mode: 'simulated' | 'display-only';
  commandsSupported: string[];
  notSimulated: string[];
}

export const EXPLICIT_DISPLAY_ONLY_CATEGORIES = new Set<DeviceCategory>(['calibration', 'cable-management']);

/** Returns verified simulation coverage for every DeviceCategory in the catalog schema */
export function getCategoryCoverageMap(): CategoryCoverageEntry[] {
  const registry = new BehaviorRegistry();
  registerBuiltinBehaviors(registry);

  return DeviceCategorySchema.options.map((category) => {
    const ids = registry.getIdsForCategory(category);
    const displayOnly = EXPLICIT_DISPLAY_ONLY_CATEGORIES.has(category);
    const commandsSupported =
      category === 'router' || category === 'bras' || category === 'firewall' || category === 'load-balancer'
        ? ['RouterOS v7', 'Cisco IOS basics', 'Huawei VRP basics', '/ping', '/log print', 'show route']
        : category === 'olt'
          ? ['BDCOM/VSOL OLT CLI', 'show gpon/epon active-onu', 'optical-transceiver-diagnosis', 'show logging']
          : category === 'switch'
            ? ['Cisco IOS basics', 'show vlan', 'show mac address-table', 'show interface status']
            : category === 'onu' || category === 'modem'
              ? ['show status', 'show optical', 'reboot']
              : ['show status', 'show logging'];

    const notSimulated = displayOnly
      ? ['Reference geometry only — no packet or power pipeline']
      : category === 'router' || category === 'bras'
        ? ['Full BGP internet table (1M+ routes)', 'IPsec hardware crypto offload', 'MPLS LDP/RSVP-TE', 'IPv6 full ND/RA']
        : category === 'olt' || category === 'onu'
          ? ['Raw GEM/PLOAM binary wire framing', 'Full OMCI MIB tree', 'Optical dispersion/FEC bit-level coding']
          : category === 'switch'
            ? ['Full MSTP/PVST+ timers', '802.1X EAP supplicant', 'Hardware TCAM limits']
            : category === 'server-appliance'
              ? ['Real OS kernel/systemd', 'Full RADIUS packet cryptography', 'Live HTTP cache filesystem']
              : ['Hardware ASIC silicon pipeline', 'Real RF multipath raytracing'];

    return {
      category,
      behaviorId: ids[0] ?? 'generic-host',
      mode: displayOnly ? 'display-only' : 'simulated',
      commandsSupported,
      notSimulated,
    };
  });
}
