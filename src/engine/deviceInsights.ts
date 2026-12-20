import type {
  CableData,
  DeviceData,
  ModuleData,
  PortData,
  SlotData,
  TourStopData,
} from '../data/schemas';
import type { LedScenario } from '../store/useAppStore';

export interface PortDeepDetails {
  typicalUse: 'uplink' | 'access' | 'mgmt' | 'console' | 'pon' | 'power' | 'usb';
  typicalUseDescription: string;
  macSerialNote: string;
  cliCommands: Array<{ tool: string; command: string; purpose: string }>;
  ledRows: Array<{ led: string; normal: string; fault: string }>;
  acceptedCables: CableData[];
  acceptedModules: ModuleData[];
}

export interface LedScenarioGuide {
  id: LedScenario;
  label: string;
  summary: string;
  visualPattern: string;
  nocActions: string[];
}

export const LED_SCENARIO_GUIDES: Record<LedScenario, LedScenarioGuide> = {
  normal: {
    id: 'normal',
    label: 'Normal Link',
    summary: 'Power rails nominal, optical/electrical carrier locked, and clean framing.',
    visualPattern: 'PWR solid green · PON/LINK solid or slow data blink green · LOS/ALM dark',
    nocActions: [
      'Confirm DDM Rx optical power is between -16 dBm and -25 dBm for PON or within optic datasheet bounds.',
      'Verify interface counters show 0 CRC/FCS errors and expected negotiated speed.',
    ],
  },
  los: {
    id: 'los',
    label: 'LOS Alarm',
    summary: 'Loss of Signal — receiver photodiode detects no incoming laser light (< -30 dBm).',
    visualPattern: 'PWR solid green · PON dark · LOS fast-blinking or solid red',
    nocActions: [
      'Check physical patch cord seating and confirm SC/APC vs SC/UPC bulkhead cleanliness.',
      'Query OLT Rx diagnostics (`show gpon onu-optical-transceiver-diagnosis`) or inspect TJ/splitter box for fiber break or tight bend (< 30 mm).',
      'Dispatch field splicer with VFL / optical power meter if upstream splitter ports are also down.',
    ],
  },
  'link-down': {
    id: 'link-down',
    label: 'Link Down',
    summary: 'Chassis powered and CPU running, but Ethernet/SFP/PON carrier is absent or admin-disabled.',
    visualPattern: 'PWR/SYS solid green/blue · Port LINK/ACT LED dark · LOS dark',
    nocActions: [
      'Verify port is enabled (`no shutdown` / `disabled=no`) and check remote peer interface link status.',
      'For SFP/SFP+ cages, inspect `eeprom` detection and confirm 1G vs 10G speed/auto-negotiation match.',
      'Test UTP wiremap (`cable-test`) or swap suspect RJ45/LC patch cord.',
    ],
  },
  flapping: {
    id: 'flapping',
    label: 'Link Flapping',
    summary: 'Intermittent carrier drops caused by marginal optical budget, dirty ferrules, or failing RJ45 crimps.',
    visualPattern: 'PWR solid green · PON/LINK rapidly toggling green/amber every 1–3 seconds',
    nocActions: [
      'Inspect interface flap log and DDM Rx power oscillation (`-26 dBm` to `-29 dBm` borderline sensitivity).',
      'Clean LC/SC ceramic ferrules with One-Click cleaner and re-terminate oxidized RJ45 jacks.',
      'Check if PoE budget over-subscription or overheating SFP (>75 °C) is resetting the PHY.',
    ],
  },
  'rogue-onu': {
    id: 'rogue-onu',
    label: 'Rogue ONU',
    summary: 'Faulty subscriber ONU BOSA keeps 1310 nm upstream laser continuously ON, jamming all 64/128 ONUs on that PON port.',
    visualPattern: 'PON port amber/red burst contention · multiple ONUs drop simultaneously into LOS',
    nocActions: [
      'Run `show pon rogue-onu` / disable suspicious ONU serials one-by-one on the OLT PON port to isolate the jamming laser.',
      'Verify optical Rx power spikes or upstream CRC burst errors across sibling ONUs on the same splitter.',
      'Replace the defective ONU immediately—its laser driver cannot switch off between TDMA timeslots.',
    ],
  },
  overheating: {
    id: 'overheating',
    label: 'Overheating',
    summary: 'Chassis thermal sensor or SFP+ DDM transceiver exceeds safe threshold (>70 °C PCB / >75 °C optic).',
    visualPattern: 'PWR green · SYS/ALM/FAULT fast-blinking amber or red · fans running 100% RPM',
    nocActions: [
      'Check `/system health print` (MikroTik) or `display temperature` / `show env temp` for fan failure or clogged side honeycomb vents.',
      'Inspect SFP+ module DDM temperatures—10GBASE-T copper SFPs run 15–20 °C hotter than optical SR/LR modules.',
      'Restore 1U rack intake clearance, clean dust filters, and swap seized fan trays immediately.',
    ],
  },
  'psu-fail': {
    id: 'psu-fail',
    label: 'PSU / Redundant Fail',
    summary: 'Secondary AC/DC feed lost, blown fuse, or redundant power supply rail dropped below nominal voltage.',
    visualPattern: 'PWR1 green · PWR2 dark or amber · ALM/FAULT slow-blinking amber',
    nocActions: [
      'Inspect IEC C14 / -48V DC rectifier breaker and test secondary UPS/ATS feed voltage.',
      'Query PSU status (`display power` / `/system health print` / `show environment power`) to verify whether PSU-A or PSU-B faulted.',
      'Re-seat hot-swap PSU latch or replace failed rectifier module without dropping live traffic on surviving rail.',
    ],
  },
  booting: {
    id: 'booting',
    label: 'Booting',
    summary: 'Power-on self-test (POST) and kernel startup sequence cascading across panel LEDs.',
    visualPattern: 'Sequential wave: PWR blinks → SYS sweeps → Link LEDs flash → Solid ready',
    nocActions: [
      'Allow 45–120 seconds for RouterOS/VRP/OMCI initialization before diagnosing a link failure.',
      'Attach serial console (9600/115200 8N1) if SYS remains stuck blinking past 3 minutes.',
    ],
  },
  'link-flapping': {
    id: 'link-flapping',
    label: 'Link Flapping',
    summary: 'Intermittent carrier drops caused by marginal optical budget, dirty ferrules, or failing RJ45 crimps.',
    visualPattern: 'PWR solid green · PON/LINK rapidly toggling amber at 4 Hz',
    nocActions: [
      'Inspect interface flap log and DDM Rx power oscillation (`-26 dBm` to `-29 dBm` borderline sensitivity).',
      'Clean LC/SC ceramic ferrules with One-Click cleaner and re-terminate oxidized RJ45 jacks.',
    ],
  },
  '100m-negotiation': {
    id: '100m-negotiation',
    label: '100M Negotiation',
    summary: 'Copper Ethernet link downgraded silently from 1 Gbps to 100 Mbps due to broken wire pair.',
    visualPattern: 'LINK/LAN illuminates amber instead of green',
    nocActions: [
      'Run built-in copper TDR cable-test to spot open pins 4–5 (blue) or 7–8 (brown).',
      'Re-crimp RJ45 plug to T568B and verify all 4 pairs negotiate 1000BASE-T.',
    ],
  },
  'high-traffic': {
    id: 'high-traffic',
    label: 'High Traffic',
    summary: 'Heavy sustained packet load driving fast activity flicker proportional to traffic slider.',
    visualPattern: 'LINK/PON/ACT rapidly flickering proportional to throughput',
    nocActions: [
      'Check interface bps utilization, CPU/ASIC queues, and drop/FCS counters.',
      'Verify optical DDM temperature and consider load balancing or uplink upgrade if saturated.',
    ],
  },
  overheat: {
    id: 'overheat',
    label: 'Overheat',
    summary: 'Chassis thermal sensor or SFP+ DDM transceiver exceeds safe threshold (>70 °C PCB / >75 °C optic).',
    visualPattern: 'PWR green · SYS/ALM/FAULT fast-blinking red · fans running 100% RPM',
    nocActions: [
      'Check `/system health print` or `show env temp` for fan failure or clogged side intake vents.',
      'Inspect SFP+ module DDM temperatures and swap seized fan trays immediately.',
    ],
  },
  'firmware-upgrade': {
    id: 'firmware-upgrade',
    label: 'Firmware Upgrade',
    summary: 'Flash storage write in progress — interrupting power can brick the bootloader.',
    visualPattern: 'SYS/USR/PON double-flash amber/blue',
    nocActions: [
      'Keep AC/DC power uninterrupted until the automatic reboot completes.',
      'Verify running firmware version and backup config once system returns online.',
    ],
  },
};

export function inferPortUse(
  port: PortData,
  device: DeviceData,
): PortDeepDetails['typicalUse'] {
  if (port.typicalUse) return port.typicalUse;
  if (port.type === 'console' || port.medium === 'serial') return 'console';
  if (port.type === 'mgmt' || /mgmt|oob|aux/i.test(port.label)) return 'mgmt';
  if (port.type === 'DC' || port.medium === 'power') return 'power';
  if (port.type === 'USB' || port.medium === 'usb') return 'usb';
  if (port.ponType && port.ponType !== 'N/A') return 'pon';
  if (
    device.category === 'router' ||
    port.type === 'SFP+' ||
    port.type === 'SFP28' ||
    port.type === 'QSFP+' ||
    /uplink|wan/i.test(port.label)
  ) {
    return 'uplink';
  }
  return 'access';
}

const USE_DESCRIPTIONS: Record<PortDeepDetails['typicalUse'], string> = {
  uplink: 'High-capacity trunk/NNI interface carrying aggregated VLANs, BGP peering, or upstream transit.',
  access: 'Subscriber or endpoint access port delivering L2/L3 Ethernet (and optional PoE) to APs, ONUs, or hosts.',
  mgmt: 'Dedicated out-of-band (OOB) management port isolated on a separate VRF/subnet for NOC SSH/Winbox/SNMP access.',
  console: 'RS-232 serial UART interface (9600/115200 8N1) for bare-metal boot recovery and initial CLI provisioning.',
  pon: 'Point-to-Multipoint optical distribution port carrying 1490/1577 nm downstream and 1310/1270 nm TDMA burst upstream.',
  power: 'DC barrel or terminal power input feeding internal switching regulators.',
  usb: 'USB diagnostic/storage/4G failover port for config backup or out-of-band LTE modem.',
};

export function getPortCliCommands(
  device: DeviceData,
  portName: string,
  isPon: boolean,
): Array<{ tool: string; command: string; purpose: string }> {
  const brand = device.brand.toLowerCase();
  if (brand === 'mikrotik') {
    return [
      {
        tool: 'RouterOS CLI',
        command: `/interface ethernet monitor ${portName} once`,
        purpose: 'Verify link rate, SFP DDM Tx/Rx dBm, temperature, and laser bias.',
      },
      {
        tool: 'RouterOS CLI',
        command: `/interface ethernet print stats where name="${portName}"`,
        purpose: 'Check Rx/Tx FCS errors, drops, and pause frames.',
      },
      {
        tool: 'Winbox GUI',
        command: 'Interfaces → Ethernet → Status / SFP tab',
        purpose: 'Inspect live optic wavelength, vendor EEPROM, and Rx power in dBm.',
      },
    ];
  }

  if (brand === 'cisco') {
    return [
      {
        tool: 'Cisco IOS CLI',
        command: `show interfaces ${portName} transceiver detail`,
        purpose: 'Display DOM/DDM temperature, voltage, Tx power, and Rx sensitivity headroom.',
      },
      {
        tool: 'Cisco IOS CLI',
        command: `show interfaces ${portName} status`,
        purpose: 'Confirm VLAN, duplex, speed, and inserted SFP media type.',
      },
    ];
  }

  if (brand === 'juniper') {
    return [
      {
        tool: 'Junos CLI',
        command: `show interfaces diagnostics optics ${portName}`,
        purpose: 'Inspect SFP+/QSFP+ laser bias current, Tx/Rx dBm, and alarm thresholds.',
      },
      {
        tool: 'Junos CLI',
        command: `show interfaces terse ${portName}`,
        purpose: 'Verify physical link up/down and logical unit status.',
      },
    ];
  }

  if (brand === 'huawei') {
    if (device.category === 'olt') {
      return [
        {
          tool: 'Huawei MA5600/5800 CLI',
          command: 'display ont optical-info 0 all',
          purpose: 'Check OLT Tx/Rx dBm and every registered ONT Rx optical power & temperature.',
        },
        {
          tool: 'Huawei OLT CLI',
          command: 'display ont info 0 all',
          purpose: 'Verify ONT run state, config state, serial/MAC, and ranging distance (km).',
        },
      ];
    }
    return [
      {
        tool: 'Huawei VRP / ONT',
        command: isPon ? 'display optical info' : `display interface ${portName}`,
        purpose: 'Read interface carrier state, packet errors, or ONT optical Rx power.',
      },
    ];
  }

  if (brand === 'vsol' || brand === 'bdcom' || brand === 'cdata' || brand === 'fiberhome' || brand === 'zte') {
    return [
      {
        tool: 'OLT CLI (GPON)',
        command: 'show gpon onu-optical-transceiver-diagnosis',
        purpose: 'List OLT SFP Tx power and remote ONU Rx dBm, voltage, and laser temperature.',
      },
      {
        tool: 'OLT CLI (EPON / Status)',
        command: isPon
          ? 'show epon active-onu / show gpon onu state'
          : `show interface ${portName}`,
        purpose: 'Verify ONU registration status, MAC/SN table, and ranging distance.',
      },
    ];
  }

  return [
    {
      tool: 'Device CLI / Web UI',
      command: `show interface ${portName} status`,
      purpose: 'Confirm physical link negotiation, PoE draw, and error counters.',
    },
  ];
}

export function getPortDeepDetails(
  device: DeviceData,
  target: { kind: 'port'; port: PortData } | { kind: 'slot'; slot: SlotData; module?: ModuleData },
  allCables: CableData[],
  allModules: ModuleData[],
): PortDeepDetails {
  if (target.kind === 'slot') {
    const slot = target.slot;
    const mod = target.module;
    const acceptedModules = allModules.filter((m) => slot.acceptedModuleTypes.includes(m.type));
    const isPonSlot = slot.acceptedModuleTypes.some((t) => t.includes('PON'));
    const acceptedCables = allCables.filter((c) => {
      if (c.medium === 'dac') return !isPonSlot;
      if (mod) return c.medium === mod.medium;
      return c.medium === 'smf' || c.medium === 'mmf';
    });

    return {
      typicalUse: isPonSlot ? 'pon' : 'uplink',
      typicalUseDescription: isPonSlot
        ? USE_DESCRIPTIONS.pon
        : USE_DESCRIPTIONS.uplink,
      macSerialNote:
        device.macSerialNote ??
        `Chassis base MAC & S/N sticker sits on the underside/rear bezel; SFP EEPROM carries module serial/vendor PN (not port MAC).`,
      cliCommands: getPortCliCommands(device, slot.id, isPonSlot),
      ledRows: [
        {
          led: 'LINK / ACT',
          normal: 'Solid green = optic Rx locked; blinking = active frames',
          fault: 'Dark = no Rx light, speed mismatch, or unsupported SFP EEPROM',
        },
        ...(isPonSlot
          ? [
              {
                led: 'PON / LOS',
                normal: 'Solid green = ONUs ranged & transmitting TDMA bursts',
                fault: 'Flashing amber/red = fiber cut, splitter fault, or rogue ONU collision',
              },
            ]
          : []),
      ],
      acceptedCables,
      acceptedModules,
    };
  }

  const port = target.port;
  const typicalUse = inferPortUse(port, device);
  const isPon = Boolean(port.ponType && port.ponType !== 'N/A');

  const acceptedCables = allCables.filter((c) => {
    if (port.medium === 'copper') return c.medium === 'copper';
    if (port.medium === 'smf' || port.medium === 'mmf') return c.medium === port.medium;
    return false;
  });

  const acceptedModules = allModules.filter((m) => {
    if (port.type === 'SFP') return m.type === 'SFP';
    if (port.type === 'SFP+') return m.type === 'SFP' || m.type === 'SFP+';
    if (port.type === 'PON') return m.type.includes('PON');
    return false;
  });

  const macSerialNote =
    port.macSerialNote ??
    device.macSerialNote ??
    (isPon
      ? 'PON SN / GPON Serial (12–16 char hex/ASCII) and MAC sticker are printed on the underside label and queried via OMCI/OAM.'
      : typicalUse === 'console'
        ? 'Serial console has no MAC address; device base MAC & S/N sticker is located on the bottom chassis plate.'
        : 'Hardware MAC addresses increment sequentially from the Base MAC printed on the rear/underside barcode sticker.');

  return {
    typicalUse,
    typicalUseDescription: USE_DESCRIPTIONS[typicalUse],
    macSerialNote,
    cliCommands:
      port.cliCommands?.map((cmd) => ({
        tool: 'Verify CLI',
        command: cmd,
        purpose: 'Hardware-specific interface verification command.',
      })) ?? getPortCliCommands(device, port.id, isPon),
    ledRows: [
      {
        led: 'LINK / ACT',
        normal: 'Solid green = physical carrier; blinking = TX/RX packet activity',
        fault: 'Dark = unplugged, bad crimp, or admin-disabled interface',
      },
      ...(port.poe && port.poe !== 'none'
        ? [
            {
              led: 'PoE',
              normal: `Solid amber/green = delivering ${port.poe} power cleanly`,
              fault: 'Blinking amber = over-current / PD detection fault / PoE budget full',
            },
          ]
        : []),
      ...(isPon
        ? [
            {
              led: 'PON / LOS',
              normal: 'Solid green = OLT ranging & OMCI/OAM active',
              fault: 'Red LOS = no optical signal (< -30 dBm) or feeder fiber break',
            },
          ]
        : []),
    ],
    acceptedCables,
    acceptedModules,
  };
}

export function getDeviceTourStops(device: DeviceData): TourStopData[] {
  if (device.tourStops && device.tourStops.length > 0) {
    return device.tourStops;
  }

  const w = device.dimensionsMM.width;
  const h = device.dimensionsMM.height;
  const d = device.dimensionsMM.depth;
  const maxDim = Math.max(w, h, d);
  const frontZ = d * 0.5;

  const firstUplink =
    device.slots.find((s) => /uplink|sfp/i.test(s.label)) ??
    device.slots[0] ??
    device.ports.find((p) => /uplink|sfp|ge/i.test(p.label)) ??
    device.ports[0];

  const firstPonOrAccess =
    device.slots.find((s) => /pon/i.test(s.label)) ??
    device.ports.find((p) => p.ponType && p.ponType !== 'N/A') ??
    device.ports.find((p) => p.type === 'RJ45') ??
    device.ports[0];

  const isOlt = device.category === 'olt';
  const isOnu = device.category === 'onu';

  const stops: TourStopData[] = [
    {
      id: 'tour-overview',
      title: isOlt ? '01. Meet the OLT Chassis' : isOnu ? '01. Meet the Optical Terminal' : `01. Meet ${device.model}`,
      description: device.whatIsIt,
      cameraOffsetMm: [maxDim * 0.65, maxDim * 0.45, maxDim * 1.15],
      targetOffsetMm: [0, 0, 0],
    },
  ];

  if (firstUplink) {
    stops.push({
      id: 'tour-uplink',
      title: '02. Uplink & Aggregation Interfaces',
      description:
        'NNI optical/copper uplinks connect this unit upstream to the core router or distribution switch.',
      cameraOffsetMm: [
        firstUplink.position[0] * 0.8 + 40,
        Math.max(60, h * 1.4),
        frontZ + Math.max(180, w * 0.48),
      ],
      targetOffsetMm: [
        firstUplink.position[0],
        firstUplink.position[1],
        firstUplink.position[2],
      ],
      hotspotId: firstUplink.id,
    });
  }

  if (firstPonOrAccess) {
    stops.push({
      id: 'tour-access',
      title: isOlt ? '03. PON Optical Distribution Ports' : '03. Subscriber / Access Ports',
      description: isOlt
        ? 'OLT PON transceivers split downstream 1490 nm light across up to 64/128 subscriber ONUs via passive PLC splitters.'
        : 'Access interfaces hand off Ethernet or optical service to downstream CPEs and switches.',
      cameraOffsetMm: [
        firstPonOrAccess.position[0] * 0.85 - 40,
        Math.max(55, h * 1.2),
        frontZ + Math.max(165, w * 0.44),
      ],
      targetOffsetMm: [
        firstPonOrAccess.position[0],
        firstPonOrAccess.position[1],
        firstPonOrAccess.position[2],
      ],
      hotspotId: firstPonOrAccess.id,
    });
  }

  stops.push({
    id: 'tour-internals',
    title: '04. Control Board, Power & Thermal Path',
    description: `Internal switching/routing ASIC PCB and ${device.powerInput} power supply stage (${device.powerW} W max).`,
    cameraOffsetMm: [-w * 0.42, Math.max(140, maxDim * 0.62), d * 0.72],
    targetOffsetMm: [0, 0, 0],
  });

  return stops;
}
