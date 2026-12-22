import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  BrandSchema,
  CableSchema,
  CompatibilityRuleSchema,
  ConnectorSchema,
  DeviceSchema,
  FaultScenarioSchema,
  GlossaryEntrySchema,
  LabPartDefinitionSchema,
  LessonSchema,
  ModuleSchema,
} from '../src/data/schemas';
import { countDevicesByGroup } from '../src/data/categories';

const DATA_ROOT = path.resolve(process.cwd(), 'src/data');

function readJson(relPath: string): unknown {
  const fullPath = path.join(DATA_ROOT, relPath);
  const raw = fs.readFileSync(fullPath, 'utf-8');
  return JSON.parse(raw);
}

function assertUniqueIds(items: Array<{ id: string }>, label: string): void {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) {
      throw new Error(`Duplicate ${label} id detected: "${item.id}"`);
    }
    seen.add(item.id);
  }
}

function main() {
  const brands = z.array(BrandSchema).parse(readJson('brands/brands.json'));
  assertUniqueIds(brands, 'brand');
  const brandIds = new Set(brands.map((b) => b.id));

  const deviceFiles = fs
    .readdirSync(path.join(DATA_ROOT, 'devices'))
    .filter((f) => f.endsWith('.json'));

  const allDevices = [];
  for (const file of deviceFiles) {
    const parsedJson = readJson(path.join('devices', file));
    const list = Array.isArray(parsedJson) ? parsedJson : [parsedJson];
    const validated = z.array(DeviceSchema).parse(list);
    for (const dev of validated) {
      if (!brandIds.has(dev.brand)) {
        throw new Error(`Device "${dev.id}" references unknown brand "${dev.brand}"`);
      }
      allDevices.push(dev);
    }
  }
  assertUniqueIds(allDevices, 'device');
  const deviceIds = new Set(allDevices.map((d) => d.id));

  const modules = z.array(ModuleSchema).parse(readJson('modules/index.json'));
  assertUniqueIds(modules, 'module');

  const cables = z.array(CableSchema).parse(readJson('cables/index.json'));
  assertUniqueIds(cables, 'cable');

  const connectors = z.array(ConnectorSchema).parse(readJson('connectors/index.json'));
  assertUniqueIds(connectors, 'connector');

  const rules = z.array(CompatibilityRuleSchema).parse(readJson('rules/index.json'));
  assertUniqueIds(rules, 'rule');

  const lessons = z.array(LessonSchema).parse(readJson('education/lessons.json'));
  assertUniqueIds(lessons, 'lesson');
  for (const lesson of lessons) {
    if (lesson.scene.deviceId && !deviceIds.has(lesson.scene.deviceId)) {
      throw new Error(`Lesson "${lesson.id}" references unknown device "${lesson.scene.deviceId}"`);
    }
  }

  const faults = z.array(FaultScenarioSchema).parse(readJson('education/faults.json'));
  assertUniqueIds(faults, 'fault');

  const glossary = z.array(GlossaryEntrySchema).parse(readJson('education/glossary.json'));
  assertUniqueIds(glossary, 'glossary');

  const partFiles = fs
    .readdirSync(path.join(DATA_ROOT, 'parts'))
    .filter((f) => f.endsWith('.json'));
  const parts = partFiles.map((file) =>
    LabPartDefinitionSchema.parse(readJson(path.join('parts', file))),
  );
  assertUniqueIds(parts, 'part');

  const unverifiedDevices = allDevices.filter((d) => d.unverified).length;
  const unverifiedModules = modules.filter((m) => m.unverified).length;
  const groupCounts = countDevicesByGroup(allDevices);

  console.log(
    `[validate:data] OK — ${brands.length} brands, ${allDevices.length} devices (${unverifiedDevices} unverified), ${modules.length} modules (${unverifiedModules} unverified), ${cables.length} cables, ${connectors.length} connectors, ${rules.length} rules, ${lessons.length} lessons, ${faults.length} faults, ${glossary.length} glossary terms, ${parts.length} lab parts.`,
  );
  console.log(
    `[validate:data] Groups — active: ${groupCounts.active}, passive: ${groupCounts.passive}, test: ${groupCounts.test}, infrastructure: ${groupCounts.infrastructure}, service: ${groupCounts.service}.`,
  );
}

main();
