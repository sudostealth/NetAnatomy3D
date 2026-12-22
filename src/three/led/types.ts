export type LedColor = 'green' | 'amber' | 'red' | 'blue' | 'white';

export type LedPattern =
  | 'off'
  | 'solid'
  | 'slow'
  | 'fast'
  | 'double-flash'
  | 'random'
  | 'breathing';

export type LedDeviceType =
  | 'router'
  | 'switch'
  | 'olt'
  | 'onu'
  | 'media-converter'
  | 'access-point'
  | 'firewall'
  | 'bras'
  | 'wlc'
  | 'load-balancer'
  | 'modem'
  | 'hub-repeater-bridge'
  | 'sdn-controller'
  | 'test-instrument'
  | 'rack'
  | 'pdu'
  | 'ups'
  | 'fan-tray'
  | 'cable-management'
  | 'iot-gateway'
  | 'server-appliance';

export type LedScenarioId =
  | 'normal'
  | 'booting'
  | 'link-down'
  | 'link-flapping'
  | '100m-negotiation'
  | 'high-traffic'
  | 'los'
  | 'rogue-onu'
  | 'overheat'
  | 'psu-fail'
  | 'firmware-upgrade';

export type LedRole =
  | 'pwr'
  | 'pwr2'
  | 'sys'
  | 'usr'
  | 'pon'
  | 'los'
  | 'alm'
  | 'link'
  | 'act'
  | 'wlan'
  | 'wps'
  | 'tel'
  | 'usb'
  | 'mgmt'
  | 'fx'
  | 'status'
  | 'generic';

export type LedSizeBoost = 1 | 1.5 | 2;

export interface LedBehaviorSpec {
  color: LedColor;
  pattern: LedPattern;
  stateLabelEn: string;
  stateLabelBn: string;
  meaningEn: string;
  meaningBn: string;
  tone: 'ok' | 'warn' | 'fail' | 'info' | 'off';
  /** True when explicitly documented by vendor; false = generic industry convention */
  documented: boolean;
}

export interface LedScenarioMeta {
  id: LedScenarioId;
  labelEn: string;
  labelBn: string;
  severity: 'ok' | 'warn' | 'critical' | 'info';
  visualPatternEn: string;
  visualPatternBn: string;
  nocActionEn: string;
  nocActionBn: string;
  /** Default role keywords used to focus camera on affected LEDs */
  focusRoles: LedRole[];
}

export interface LedEvaluation {
  on: boolean;
  /** Normalized brightness 0..1 */
  intensity: number;
  /** Final HDR emissive multiplier (0 when off, 3.2..6.0 when on) */
  emissiveIntensity: number;
  color: LedColor;
  hex: string;
  pattern: LedPattern;
  stateLabelEn: string;
  stateLabelBn: string;
  documented: boolean;
}

export const LED_COLOR_HEX: Record<LedColor, string> = {
  green: '#22ff6e',
  amber: '#ffb020',
  red: '#ff3b3b',
  blue: '#38b6ff',
  white: '#f4f8ff',
};

export const LED_LENS_OFF_HEX: Record<LedColor, string> = {
  green: '#162b1f',
  amber: '#2e2210',
  red: '#301618',
  blue: '#142434',
  white: '#262d36',
};
