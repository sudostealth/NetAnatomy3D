import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mm } from '../../constants';
import { LabelBadge3D } from '../../LabelBadge3D';
import {
  createBeveledBoxGeometry,
  createPrecisionFerruleGeometry,
  createStrainReliefBootGeometry,
} from '../../labGeometry';
import { getBootMaterial, getJacketMaterial, getLabMaterialSet, useLabPartMaterial } from '../../labMaterials';
import type { LabBuilderProps } from './types';

export function PatchCordPigtailBuilder({
  variant = 'patch-cord',
  polish = 'APC',
  bendRadiusMm = 35,
  color = 'yellow',
  macroDetail = false,
  clippingPlanes,
  selectedPartKey,
  dimUnselected = false,
  lightPathActive = true,
  lowQuality = false,
}: LabBuilderProps) {
  const mats = useMemo(() => getLabMaterialSet(lowQuality), [lowQuality]);
  const isPigtail = variant === 'pigtail';
  const isApc = polish === 'APC';
  const isBendViolation = bendRadiusMm < 30;

  const cordMat = useLabPartMaterial(getJacketMaterial(mats, color), 'jacket', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const housingMat = useLabPartMaterial(
    isApc ? mats.glossyBootGreen : mats.glossyBootBlue,
    'connectors',
    { clippingPlanes, selectedPartKey, dimUnselected },
  );
  const bootMat = useLabPartMaterial(
    getBootMaterial(mats, isApc ? 'green' : 'blue'),
    'connectors',
    { clippingPlanes, selectedPartKey, dimUnselected },
  );
  const ferruleMat = useLabPartMaterial(mats.zirconiaCeramic, 'connectors', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const bareCoatingMat = useLabPartMaterial(mats.matteBlackBody, 'connectors', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const bareGlassMat = useLabPartMaterial(mats.silicaCoreGlass, 'core', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });

  const tubularSegs = macroDetail ? 110 : 64;
  const radialSegs = macroDetail ? 24 : 14;

  const { curve, tubeGeo, endLeft, endRight, bendApex, bendHighlightGeo, plugGeo, bootGeo, ferruleGeo } =
    useMemo(() => {
      const r = Math.max(12, Math.min(60, bendRadiusMm));
      const loopH = mm(r * 1.45);
      const halfW = mm(r * 1.15);

      const pts = [
        new THREE.Vector3(-halfW - mm(26), -mm(18), 0),
        new THREE.Vector3(-halfW, -mm(12), 0),
        new THREE.Vector3(-halfW * 0.72, loopH * 0.65, 0),
        new THREE.Vector3(0, loopH, 0),
        new THREE.Vector3(halfW * 0.72, loopH * 0.65, 0),
        new THREE.Vector3(halfW, -mm(12), 0),
        new THREE.Vector3(halfW + mm(26), -mm(18), 0),
      ];

      const mainCurve = new THREE.CatmullRomCurve3(pts);
      const tubeRadius = isPigtail ? mm(0.95) : mm(1.5);
      const fullTube = new THREE.TubeGeometry(mainCurve, tubularSegs, tubeRadius, radialSegs, false);

      const apexCurve = new THREE.CatmullRomCurve3([
        mainCurve.getPoint(0.32),
        mainCurve.getPoint(0.5),
        mainCurve.getPoint(0.68),
      ]);
      const apexTube = new THREE.TubeGeometry(
        apexCurve,
        macroDetail ? 36 : 22,
        tubeRadius * 1.26,
        radialSegs,
        false,
      );

      const plugG = createBeveledBoxGeometry(20, 7.5, 9.0, 0.7, 0.22, macroDetail ? 10 : 6);
      const bootG = createStrainReliefBootGeometry(1.7, 3.0, 11, radialSegs, 4);
      bootG.rotateY(-Math.PI / 2);
      const ferruleG = createPrecisionFerruleGeometry(2.5, 6.5, isApc ? 8 : 0, radialSegs);
      ferruleG.rotateY(Math.PI / 2);

      return {
        curve: mainCurve,
        tubeGeo: fullTube,
        bendHighlightGeo: apexTube,
        endLeft: pts[0],
        endRight: pts[pts.length - 1],
        bendApex: new THREE.Vector3(0, loopH, 0),
        plugGeo: plugG,
        bootGeo: bootG,
        ferruleGeo: ferruleG,
      };
    }, [bendRadiusMm, isApc, isPigtail, macroDetail, radialSegs, tubularSegs]);

  useEffect(() => {
    return () => {
      tubeGeo.dispose();
      bendHighlightGeo.dispose();
      plugGeo.dispose();
      bootGeo.dispose();
      ferruleGeo.dispose();
    };
  }, [bendHighlightGeo, bootGeo, ferruleGeo, plugGeo, tubeGeo]);

  const pulseRef = useRef<THREE.Mesh>(null);
  const leakPulseRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!lightPathActive) return;
    const t = (clock.getElapsedTime() * 0.45) % 1;
    if (pulseRef.current) {
      const p = curve.getPointAt(t);
      pulseRef.current.position.copy(p);
    }
    if (leakPulseRef.current) {
      if (isBendViolation && t > 0.45 && t < 0.75) {
        leakPulseRef.current.visible = true;
        const frac = (t - 0.45) / 0.3;
        leakPulseRef.current.position.set(
          bendApex.x + frac * mm(10),
          bendApex.y + frac * mm(12),
          0,
        );
      } else {
        leakPulseRef.current.visible = false;
      }
    }
  });

  return (
    <group name="patch-cord-pigtail">
      <mesh geometry={tubeGeo} material={cordMat} castShadow receiveShadow />

      {/* Bend Radius Stress Zone */}
      <mesh geometry={bendHighlightGeo}>
        <meshStandardMaterial
          color={isBendViolation ? '#ef4444' : '#10b981'}
          emissive={isBendViolation ? '#ef4444' : '#000000'}
          emissiveIntensity={isBendViolation ? 1.5 : 0}
          transparent
          opacity={isBendViolation ? 0.88 : 0.25}
          roughness={0.35}
        />
      </mesh>

      {/* Reference Bend Radius Gauge Ring */}
      <mesh position={[bendApex.x, bendApex.y - mm(bendRadiusMm), 0]}>
        <ringGeometry args={[mm(bendRadiusMm - 0.65), mm(bendRadiusMm), 48]} />
        <meshBasicMaterial
          color={isBendViolation ? '#ef4444' : '#38bdf8'}
          side={THREE.DoubleSide}
          transparent
          opacity={0.48}
        />
      </mesh>

      {/* Light Path Pulse along curved patch cord */}
      {lightPathActive && (
        <>
          <mesh ref={pulseRef} material={isBendViolation ? mats.laserBeamAmber : mats.laserBeamCyan}>
            <sphereGeometry args={[mm(2.2), 14, 14]} />
          </mesh>
          <mesh ref={leakPulseRef} material={mats.laserBeamAmber}>
            <sphereGeometry args={[mm(1.3), 10, 10]} />
          </mesh>
        </>
      )}

      <LabelBadge3D
        position={[bendApex.x, bendApex.y + mm(10), 0]}
        text={
          isBendViolation
            ? `R = ${bendRadiusMm} mm (< 30 mm macro-bend loss!)`
            : `R = ${bendRadiusMm} mm (Safe >= 30 mm)`
        }
        tone={isBendViolation ? 'red' : 'cyan'}
      />

      {/* Left Beveled SC Connector + Lathe Boot */}
      <group position={[endLeft.x - mm(10), endLeft.y, 0]} rotation={[0, 0, -0.25]}>
        <mesh geometry={plugGeo} material={housingMat} castShadow />
        <mesh position={[mm(12), 0, 0]} geometry={bootGeo} material={bootMat} castShadow />
        <mesh position={[-mm(13), 0, 0]} geometry={ferruleGeo} material={ferruleMat} />
      </group>

      {/* Right End: Second Connector OR Cleaved Pigtail Tip */}
      {isPigtail ? (
        <group position={[endRight.x + mm(8), endRight.y, 0]} rotation={[0, 0, 0.25]}>
          <mesh rotation={[0, 0, Math.PI / 2]} material={bareCoatingMat}>
            <cylinderGeometry args={[mm(0.55), mm(0.55), mm(14), 14]} />
          </mesh>
          <mesh position={[mm(11), 0, 0]} rotation={[0, 0, Math.PI / 2]} material={bareGlassMat}>
            <cylinderGeometry args={[mm(0.24), mm(0.24), mm(10), 12]} />
          </mesh>
        </group>
      ) : (
        <group position={[endRight.x + mm(10), endRight.y, 0]} rotation={[0, 0, 0.25]}>
          <mesh geometry={plugGeo} material={housingMat} castShadow />
          <mesh
            position={[-mm(12), 0, 0]}
            rotation={[0, Math.PI, 0]}
            geometry={bootGeo}
            material={bootMat}
            castShadow
          />
          <mesh
            position={[mm(13), 0, 0]}
            rotation={[0, Math.PI, 0]}
            geometry={ferruleGeo}
            material={ferruleMat}
          />
        </group>
      )}
    </group>
  );
}
