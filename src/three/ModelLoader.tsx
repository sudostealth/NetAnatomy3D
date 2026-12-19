import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { DeviceData } from '../data/schemas';
import { getReferenceDeviceById } from '../data/referenceLoader';
import { FallbackBox } from './builders/FallbackBox';
import { GenericNetworkChassis } from './builders/GenericNetworkChassis';
import { getProceduralBuilder } from './builders/registry';
import { ReferenceChassisBuilder } from './parts/ReferenceChassisBuilder';

interface ModelLoaderProps {
  device: DeviceData;
  forceFallback?: boolean;
  lowQuality?: boolean;
  onBoundsReady?: (bounds: THREE.Box3) => void;
}

type LoadStatus = 'idle' | 'loading' | 'loaded' | 'error';

export function ModelLoader({
  device,
  forceFallback = false,
  lowQuality = false,
  onBoundsReady,
}: ModelLoaderProps) {
  const [glbScene, setGlbScene] = useState<THREE.Group | null>(null);
  const [loadStatus, setLoadStatus] = useState<LoadStatus>('idle');

  const reference = useMemo(
    () => (forceFallback ? undefined : getReferenceDeviceById(device.id)),
    [device.id, forceFallback],
  );

  const ProceduralBuilder = useMemo(
    () => (forceFallback || reference ? null : getProceduralBuilder(device.builder)),
    [device.builder, forceFallback, reference],
  );

  useEffect(() => {
    if (forceFallback || !device.modelPath) {
      setGlbScene(null);
      setLoadStatus('idle');
      return;
    }

    let cancelled = false;
    setLoadStatus('loading');
    setGlbScene(null);

    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('/draco/');

    const gltfLoader = new GLTFLoader();
    gltfLoader.setDRACOLoader(dracoLoader);
    gltfLoader.setMeshoptDecoder(MeshoptDecoder);

    gltfLoader.load(
      device.modelPath,
      (gltf) => {
        if (cancelled) return;
        const root = gltf.scene;
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        const box = new THREE.Box3().setFromObject(root);
        onBoundsReady?.(box);
        setGlbScene(root);
        setLoadStatus('loaded');
      },
      undefined,
      () => {
        if (cancelled) return;
        setLoadStatus('error');
      },
    );

    return () => {
      cancelled = true;
      dracoLoader.dispose();
    };
  }, [device.modelPath, forceFallback, onBoundsReady]);

  if (forceFallback) {
    return <FallbackBox dimensionsMm={reference ? reference.dimensionsMM : device.dimensionsMM} />;
  }

  if (device.modelPath) {
    if (loadStatus === 'loading') {
      return <FallbackBox dimensionsMm={device.dimensionsMM} isLoadingSkeleton />;
    }
    if (loadStatus === 'loaded' && glbScene) {
      return <primitive object={glbScene} />;
    }
    if (loadStatus === 'error' && !reference && !ProceduralBuilder) {
      return (
        <FallbackBox
          dimensionsMm={device.dimensionsMM}
          label={`GLB NOT FOUND (${device.modelPath})`}
        />
      );
    }
  }

  if (reference) {
    return (
      <ReferenceChassisBuilder
        device={device}
        reference={reference}
        lowQuality={lowQuality}
      />
    );
  }

  if (ProceduralBuilder) {
    return <ProceduralBuilder />;
  }

  return <GenericNetworkChassis device={device} />;
}
