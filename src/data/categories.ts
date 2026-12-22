import type { DeviceCategory, DeviceData } from './schemas';

export type CatalogGroupId =
  | 'active'
  | 'passive'
  | 'test'
  | 'infrastructure'
  | 'service';

export interface CatalogGroupMeta {
  id: CatalogGroupId;
  /** Translation key under catalog.groups.* */
  i18nKey: `groups.${CatalogGroupId}`;
  /** Home stats translation key under home.stats.* */
  homeStatKey: `stats.${CatalogGroupId}`;
  /** Categories belonging to this group */
  categories: readonly DeviceCategory[];
  /** Search keywords for command palette matching */
  keywords: readonly string[];
}

export const ALL_DEVICE_CATEGORIES: readonly DeviceCategory[] = [
  // Active
  'router',
  'switch',
  'olt',
  'onu',
  'media-converter',
  'access-point',
  'firewall',
  'bras',
  'wlc',
  'load-balancer',
  'modem',
  'hub-repeater-bridge',
  'sdn-controller',
  // Passive and cabling
  'splitter',
  'odf',
  'patch-panel',
  'attenuator',
  'wdm',
  'splice-closure',
  'fdb-box',
  'coax-splitter',
  // Test and measurement
  'test-instrument',
  // Rack and power (infrastructure)
  'rack',
  'pdu',
  'ups',
  'fan-tray',
  'cable-management',
  'iot-gateway',
  // Service nodes
  'server-appliance',
  // Reference fixture
  'calibration',
] as const;

export const CATALOG_GROUPS: readonly CatalogGroupMeta[] = [
  {
    id: 'active',
    i18nKey: 'groups.active',
    homeStatKey: 'stats.active',
    categories: [
      'router',
      'switch',
      'olt',
      'onu',
      'media-converter',
      'access-point',
      'firewall',
      'bras',
      'wlc',
      'load-balancer',
      'modem',
      'hub-repeater-bridge',
      'sdn-controller',
    ],
    keywords: [
      'active',
      'router',
      'switch',
      'olt',
      'onu',
      'firewall',
      'bras',
      'bng',
      'wlc',
      'load balancer',
      'modem',
      'cpe',
      'hub',
      'repeater',
      'bridge',
      'sdn',
      'gateway',
    ],
  },
  {
    id: 'passive',
    i18nKey: 'groups.passive',
    homeStatKey: 'stats.passive',
    categories: [
      'splitter',
      'odf',
      'patch-panel',
      'attenuator',
      'wdm',
      'splice-closure',
      'fdb-box',
      'coax-splitter',
    ],
    keywords: [
      'passive',
      'cabling',
      'splitter',
      'odf',
      'patch panel',
      'attenuator',
      'wdm',
      'cwdm',
      'dwdm',
      'splice closure',
      'fdb',
      'nap',
      'coax',
      'coaxial',
      'pigtail',
      'fiber',
    ],
  },
  {
    id: 'test',
    i18nKey: 'groups.test',
    homeStatKey: 'stats.test',
    categories: ['test-instrument'],
    keywords: [
      'test',
      'measurement',
      'otdr',
      'opm',
      'optical power meter',
      'light source',
      'vfl',
      'visual fault locator',
      'fiber identifier',
      'cable tester',
      'protocol analyzer',
      'sniffer',
    ],
  },
  {
    id: 'infrastructure',
    i18nKey: 'groups.infrastructure',
    homeStatKey: 'stats.infrastructure',
    categories: ['rack', 'pdu', 'ups', 'fan-tray', 'cable-management', 'iot-gateway'],
    keywords: [
      'rack',
      'cabinet',
      '19-inch',
      'power',
      'pdu',
      'ups',
      'fan tray',
      'cable management',
      'brush panel',
      'iot gateway',
      'wisgate',
      'rakwireless',
      'chassis',
      'shelf',
    ],
  },
  {
    id: 'service',
    i18nKey: 'groups.service',
    homeStatKey: 'stats.service',
    categories: ['server-appliance'],
    keywords: [
      'service',
      'server',
      'appliance',
      'aaa',
      'radius',
      'tacacs',
      'cdn',
      'mec',
      'ids',
      'ips',
      'vpn',
      '5g',
      'amf',
      'smf',
      'upf',
    ],
  },
] as const;

export function getCatalogGroupByCategory(category: DeviceCategory): CatalogGroupId | 'reference' {
  for (const group of CATALOG_GROUPS) {
    if (group.categories.includes(category)) {
      return group.id;
    }
  }
  return 'reference';
}

export function getCatalogGroupMeta(id: CatalogGroupId): CatalogGroupMeta | undefined {
  return CATALOG_GROUPS.find((g) => g.id === id);
}

export function isValidCatalogGroupId(value: string | null): value is CatalogGroupId {
  return (
    value === 'active' ||
    value === 'passive' ||
    value === 'test' ||
    value === 'infrastructure' ||
    value === 'service'
  );
}

export function isValidDeviceCategory(value: string | null): value is DeviceCategory {
  return value !== null && (ALL_DEVICE_CATEGORIES as readonly string[]).includes(value);
}

export function countDevicesByGroup(devices: readonly DeviceData[]): Record<CatalogGroupId, number> {
  const counts: Record<CatalogGroupId, number> = {
    active: 0,
    passive: 0,
    test: 0,
    infrastructure: 0,
    service: 0,
  };
  for (const dev of devices) {
    const g = getCatalogGroupByCategory(dev.category);
    if (g !== 'reference') {
      counts[g] += 1;
    }
  }
  return counts;
}
