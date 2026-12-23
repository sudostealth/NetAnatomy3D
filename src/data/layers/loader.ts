import layersEnRaw from './layers.en.json';
import layersBnRaw from './layers.bn.json';
import headersRaw from './headers.json';
import devicesRaw from './deviceMapping.json';
import quizzesRaw from './quizzes.json';
import {
  DeviceLayerMapEntrySchema,
  LayersLocaleDocSchema,
  LayersQuizzesFileSchema,
  ProtocolHeaderSpecSchema,
  type DeviceLayerMapEntry,
  type LayerDefinition,
  type LayerNumber,
  type LayersDataset,
  type LayersLocaleDoc,
  type LayersQuizzesFile,
  type ProtocolHeaderSpec,
} from './schema';
import { z } from 'zod';

let cached: LayersDataset | null = null;

export function getLayersDataset(): LayersDataset {
  if (cached) return cached;
  const en = LayersLocaleDocSchema.parse(layersEnRaw);
  const bn = LayersLocaleDocSchema.parse(layersBnRaw);
  const headers = z.array(ProtocolHeaderSpecSchema).parse(headersRaw);
  const devices = z.array(DeviceLayerMapEntrySchema).parse(devicesRaw);
  const quizzes = LayersQuizzesFileSchema.parse(quizzesRaw);

  cached = { en, bn, headers, devices, quizzes };
  return cached;
}

export function getLayersLocaleDoc(locale: 'en' | 'bn'): LayersLocaleDoc {
  const ds = getLayersDataset();
  return locale === 'bn' ? ds.bn : ds.en;
}

export function getLayerDefinition(locale: 'en' | 'bn', layer: LayerNumber): LayerDefinition {
  const doc = getLayersLocaleDoc(locale);
  return doc.layers.find((l) => l.number === layer) ?? doc.layers[0];
}

export function getLayerHeaders(layer: LayerNumber): ProtocolHeaderSpec[] {
  return getLayersDataset().headers.filter((h) => h.layer === layer);
}

export function getAllHeaders(): ProtocolHeaderSpec[] {
  return getLayersDataset().headers;
}

export function getDevicesForLayer(layer: LayerNumber): DeviceLayerMapEntry[] {
  return getLayersDataset().devices.filter((d) => d.layers.includes(layer));
}

export function getLayerDeviceMappings(): DeviceLayerMapEntry[] {
  return getLayersDataset().devices;
}

export function getLayerDeviceEntry(deviceId: string): DeviceLayerMapEntry | undefined {
  return getLayersDataset().devices.find((d) => d.deviceId === deviceId);
}

export function getLayersQuizzes(): LayersQuizzesFile {
  return getLayersDataset().quizzes;
}
