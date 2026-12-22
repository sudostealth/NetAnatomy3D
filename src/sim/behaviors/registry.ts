import type { DeviceCategory } from '../../data/schemas';
import type { DeviceBehavior } from './types';

/**
 * Global behavior registry keyed by behavior id and mapped from DeviceCategory.
 * New devices added under /src/data automatically inherit the right simulation
 * pipeline with zero code changes.
 */
export class BehaviorRegistry {
  private byId = new Map<string, DeviceBehavior>();
  private byCategory = new Map<DeviceCategory, string[]>();
  private fallbackId = 'generic-host';

  register(behavior: DeviceBehavior): void {
    this.byId.set(behavior.id, behavior);
    for (const cat of behavior.categories) {
      const list = this.byCategory.get(cat) ?? [];
      if (!list.includes(behavior.id)) list.push(behavior.id);
      this.byCategory.set(cat, list);
    }
  }

  getById(id: string): DeviceBehavior | undefined {
    return this.byId.get(id);
  }

  getIdsForCategory(category: DeviceCategory): string[] {
    const ids = this.byCategory.get(category);
    if (ids && ids.length > 0) return [...ids];
    return this.byId.has(this.fallbackId) ? [this.fallbackId] : [];
  }

  resolve(behaviorIds: string[]): DeviceBehavior[] {
    return behaviorIds
      .map((id) => this.byId.get(id))
      .filter((b): b is DeviceBehavior => Boolean(b));
  }

  listAll(): DeviceBehavior[] {
    return [...this.byId.values()];
  }
}
