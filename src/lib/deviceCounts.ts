import type { DeviceData } from '../data/schemas';

/**
 * Counts physical front/rear/side ports + cages from a device's 6-face specification
 * (respecting `props.portCount` on port arrays), falling back to `ports.length + slots.length`
 * when a device defines no discrete face port elements.
 */
export function countPhysicalPorts(device: Pick<DeviceData, 'faces' | 'ports' | 'slots'>): number {
  if (device.faces) {
    let sum = 0;
    for (const face of Object.values(device.faces)) {
      if (!face?.elements) continue;
      for (const el of face.elements) {
        if (el.kind !== 'port') continue;
        const pc = el.props?.portCount;
        sum += typeof pc === 'number' && pc > 0 ? pc : 1;
      }
    }
    if (sum > 0) return sum;
  }
  return (device.ports?.length ?? 0) + (device.slots?.length ?? 0);
}
