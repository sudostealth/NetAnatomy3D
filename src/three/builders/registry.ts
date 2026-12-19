import type { ComponentType } from 'react';
import { TestCalibrationCube } from './TestCalibrationCube';
import { Rj45AssemblyBuilder } from './parts/Rj45AssemblyBuilder';
import { UtpCableBuilder } from './parts/UtpCableBuilder';
import { FiberCrossSectionBuilder } from './parts/FiberCrossSectionBuilder';
import { FiberConnectorBuilder } from './parts/FiberConnectorBuilder';
import { PatchCordPigtailBuilder } from './parts/PatchCordPigtailBuilder';
import { TransceiverModuleBuilder } from './parts/TransceiverModuleBuilder';
import { PlcSplitterBuilder } from './parts/PlcSplitterBuilder';
import { OnuStickAndBoardBuilder } from './parts/OnuStickAndBoardBuilder';
import type { LabBuilderProps } from './parts/types';

const BUILDER_REGISTRY: Record<string, ComponentType<LabBuilderProps>> = {
  'test-calibration-cube': TestCalibrationCube,
  'rj45-assembly': Rj45AssemblyBuilder,
  'utp-cable': UtpCableBuilder,
  'fiber-cross-section': FiberCrossSectionBuilder,
  'fiber-connector': FiberConnectorBuilder,
  'patch-cord': PatchCordPigtailBuilder,
  'transceiver-module': TransceiverModuleBuilder,
  'plc-splitter': PlcSplitterBuilder,
  'onu-stick-pcb': OnuStickAndBoardBuilder,
};

export function getProceduralBuilder(builderId?: string): ComponentType<LabBuilderProps> | null {
  if (!builderId) return null;
  return BUILDER_REGISTRY[builderId] ?? null;
}
