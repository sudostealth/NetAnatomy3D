import type { SourceBadge } from '../types';

export type WifiBand = '2.4GHz' | '5GHz';
export type WifiSecurity = 'open' | 'wpa2-psk' | 'wpa3-sae' | 'wpa2-enterprise';
export type ApAdoptionState = 'discovered' | 'adopting' | 'adopted' | 'online' | 'offline';

export interface AccessPointState {
  id: string;
  name: string;
  ssid: string;
  security: WifiSecurity;
  band: WifiBand;
  channel: number;
  txPowerDbm: number;
  maxClients: number;
  poeClass: '802.3af' | '802.3at' | '802.3bt';
  poeDrawW: number;
  poweredOn: boolean;
  adoptionState: ApAdoptionState;
  xMeters: number;
  yMeters: number;
  connectedClients: string[];
}

export interface WifiClientState {
  id: string;
  name: string;
  xMeters: number;
  yMeters: number;
  associatedApId: string | null;
  rssiDbm: number;
  roamCount: number;
}

export interface ChannelOverlapWarning {
  apA: string;
  apB: string;
  band: WifiBand;
  channels: [number, number];
  severity: 'warn' | 'critical';
  note: string;
}

/**
 * Simplified log-distance path loss model for indoor ISP/enterprise Wi-Fi:
 * RSSI(dBm) = TxPower - FSPL(1m) - 10 * n * log10(d) - wallLossDb
 */
export function computeWifiRssiDbm(params: {
  txPowerDbm: number;
  distanceMeters: number;
  band: WifiBand;
  walls?: number;
}): number {
  const d = Math.max(1, params.distanceMeters);
  const fspl1m = params.band === '5GHz' ? 46.4 : 40.0;
  const pathLossExp = params.band === '5GHz' ? 3.0 : 2.6;
  const wallLoss = (params.walls ?? 0) * (params.band === '5GHz' ? 7 : 4.5);
  return Number((params.txPowerDbm - fspl1m - 10 * pathLossExp * Math.log10(d) - wallLoss).toFixed(1));
}

export function getApPoeDrawW(poeClass: AccessPointState['poeClass'], clientCount: number): number {
  const base = poeClass === '802.3bt' ? 22 : poeClass === '802.3at' ? 14.5 : 8.5;
  return Number((base + Math.min(clientCount, 30) * 0.25).toFixed(1));
}

/** Advance WLC adoption state machine */
export function stepWlcAdoption(ap: AccessPointState, wlcReachable: boolean): AccessPointState {
  if (!ap.poweredOn || !wlcReachable) {
    return { ...ap, adoptionState: 'offline' };
  }
  const next: ApAdoptionState =
    ap.adoptionState === 'offline' || ap.adoptionState === 'discovered'
      ? 'adopting'
      : ap.adoptionState === 'adopting'
        ? 'adopted'
        : 'online';
  return { ...ap, adoptionState: next };
}

/** Associate or roam client to strongest online AP above -78 dBm (with 4 dB hysteresis) */
export function evaluateClientRoaming(
  client: WifiClientState,
  aps: AccessPointState[],
  walls = 0,
): { client: WifiClientState; roamed: boolean; rssiByAp: Record<string, number>; source: SourceBadge } {
  const rssiByAp: Record<string, number> = {};
  let bestAp: AccessPointState | null = null;
  let bestRssi = -999;

  for (const ap of aps) {
    if (!ap.poweredOn || ap.adoptionState !== 'online') continue;
    const dist = Math.hypot(client.xMeters - ap.xMeters, client.yMeters - ap.yMeters);
    const rssi = computeWifiRssiDbm({ txPowerDbm: ap.txPowerDbm, distanceMeters: dist, band: ap.band, walls });
    rssiByAp[ap.id] = rssi;
    if (rssi > bestRssi) {
      bestRssi = rssi;
      bestAp = ap;
    }
  }

  const currentRssi = client.associatedApId ? (rssiByAp[client.associatedApId] ?? -999) : -999;
  if (!bestAp || bestRssi < -78) {
    return {
      client: { ...client, associatedApId: null, rssiDbm: bestRssi === -999 ? -95 : bestRssi },
      roamed: client.associatedApId !== null,
      rssiByAp,
      source: 'simulated',
    };
  }

  const shouldSwitch =
    client.associatedApId === null ||
    currentRssi < -78 ||
    (bestAp.id !== client.associatedApId && bestRssi > currentRssi + 4);

  if (shouldSwitch) {
    const roamed = client.associatedApId !== null && client.associatedApId !== bestAp.id;
    return {
      client: {
        ...client,
        associatedApId: bestAp.id,
        rssiDbm: bestRssi,
        roamCount: client.roamCount + (roamed ? 1 : 0),
      },
      roamed,
      rssiByAp,
      source: 'simulated',
    };
  }

  return {
    client: { ...client, rssiDbm: currentRssi },
    roamed: false,
    rssiByAp,
    source: 'simulated',
  };
}

/** Detect co-channel or adjacent overlapping 2.4 GHz / 5 GHz interference */
export function detectChannelOverlap(aps: AccessPointState[]): ChannelOverlapWarning[] {
  const warnings: ChannelOverlapWarning[] = [];
  for (let i = 0; i < aps.length; i++) {
    for (let j = i + 1; j < aps.length; j++) {
      const a = aps[i];
      const b = aps[j];
      if (!a.poweredOn || !b.poweredOn || a.band !== b.band) continue;
      const diff = Math.abs(a.channel - b.channel);
      if (a.band === '2.4GHz' && diff < 5) {
        warnings.push({
          apA: a.name,
          apB: b.name,
          band: a.band,
          channels: [a.channel, b.channel],
          severity: diff === 0 ? 'warn' : 'critical',
          note:
            diff === 0
              ? `Co-channel contention on 2.4 GHz ch ${a.channel}`
              : `Adjacent overlapping 2.4 GHz channels (${a.channel} vs ${b.channel}) — use non-overlapping 1/6/11`,
        });
      } else if (a.band === '5GHz' && diff === 0) {
        warnings.push({
          apA: a.name,
          apB: b.name,
          band: a.band,
          channels: [a.channel, b.channel],
          severity: 'warn',
          note: `Co-channel reuse on 5 GHz ch ${a.channel}`,
        });
      }
    }
  }
  return warnings;
}
