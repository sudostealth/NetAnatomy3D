import { useMemo } from 'react';
import { Line } from '@react-three/drei';
import type { ReferenceDevice } from '../../data/referenceSchema';
import type { ParsedReferenceElement } from '../../data/referenceLoader';
import { mm } from '../constants';
import { LabelBadge3D } from '../LabelBadge3D';
import { getPbrMaterialLibrary } from '../materials/pbrLibrary';

export function ArticulatedAntenna({
  parsed,
  position,
  rotation,
  isPlastic,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
  isPlastic: boolean;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const bodyMat = isPlastic ? mats.whiteAbsMatte : mats.darkAbsMatte;
  const hingeMat = mats.rubberBoot;
  const paddleHeight = mm(92);

  return (
    <group position={position} rotation={rotation}>
      {/* Knurled swivel mount collar */}
      <mesh position={[0, 0, mm(3.2)]} rotation={[Math.PI / 2, 0, 0]} material={hingeMat} castShadow>
        <cylinderGeometry args={[mm(4.2), mm(4.6), mm(7), 16]} />
      </mesh>
      {/* Articulated elbow + upright dipole paddle */}
      <group position={[0, mm(4), mm(8.5)]} rotation={[0.14, 0, 0]}>
        <mesh position={[0, paddleHeight / 2 - mm(4), 0]} material={bodyMat} castShadow>
          <boxGeometry args={[mm(9.5), paddleHeight, mm(4.2)]} />
        </mesh>
        <mesh position={[0, paddleHeight - mm(4), 0]} material={bodyMat}>
          <cylinderGeometry args={[mm(2.1), mm(2.1), mm(9.5), 10]} />
        </mesh>
      </group>
    </group>
  );
}

export function LineCardCarrier({
  parsed,
  position,
  rotation,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const w = mm(parsed.element.size.widthMM);
  const h = mm(parsed.element.size.heightMM);

  return (
    <group position={position} rotation={rotation}>
      {/* Anodized line card carrier plate recessed slightly behind ports */}
      <mesh position={[0, 0, -mm(1.0)]} material={mats.slatePowderCoat} receiveShadow>
        <boxGeometry args={[w, h, mm(1.6)]} />
      </mesh>
      {/* Left & Right card ejector levers */}
      {[-w / 2 + mm(4), w / 2 - mm(4)].map((ex, idx) => (
        <group key={idx} position={[ex, 0, mm(1.4)]}>
          <mesh material={mats.absPlasticMatte} castShadow>
            <boxGeometry args={[mm(6.5), h * 0.72, mm(3.2)]} />
          </mesh>
          <mesh position={[0, h * 0.3, mm(1.4)]} material={mats.nickelPlated}>
            <cylinderGeometry args={[mm(1.5), mm(1.5), mm(1.5), 10]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * CAD Blueprint Dimension Lines (Width, Height, Depth in mm) rendered in Blueprint mode.
 */
export function BlueprintDimensionsOverlay({
  reference,
}: {
  reference: ReferenceDevice;
}) {
  const { width, height, depth, rackUnits } = reference.dimensionsMM;
  const W = mm(width);
  const H = mm(height);
  const D = mm(depth);
  const offset = mm(Math.max(18, Math.min(34, Math.max(width, depth) * 0.08)));

  const yBottom = -H / 2 - offset * 0.7;
  const xRight = W / 2 + offset * 0.7;
  const xLeft = -W / 2 - offset * 0.7;

  return (
    <group name="blueprint-dimensions-mm">
      {/* Width line (front bottom edge) */}
      <Line
        points={[
          [-W / 2, yBottom, D / 2],
          [W / 2, yBottom, D / 2],
        ]}
        color="#38bdf8"
        lineWidth={1.6}
      />
      <Line
        points={[
          [-W / 2, -H / 2, D / 2],
          [-W / 2, yBottom - 0.04, D / 2],
        ]}
        color="#38bdf8"
        lineWidth={1}
        transparent
        opacity={0.55}
      />
      <Line
        points={[
          [W / 2, -H / 2, D / 2],
          [W / 2, yBottom - 0.04, D / 2],
        ]}
        color="#38bdf8"
        lineWidth={1}
        transparent
        opacity={0.55}
      />
      <LabelBadge3D
        position={[0, yBottom - 0.05, D / 2]}
        text={`W: ${width} mm`}
        tone="cyan"
        heightScale={0.028}
      />

      {/* Height line (right front vertical edge) */}
      <Line
        points={[
          [xRight, -H / 2, D / 2],
          [xRight, H / 2, D / 2],
        ]}
        color="#38bdf8"
        lineWidth={1.6}
      />
      <Line
        points={[
          [W / 2, -H / 2, D / 2],
          [xRight + 0.04, -H / 2, D / 2],
        ]}
        color="#38bdf8"
        lineWidth={1}
        transparent
        opacity={0.55}
      />
      <Line
        points={[
          [W / 2, H / 2, D / 2],
          [xRight + 0.04, H / 2, D / 2],
        ]}
        color="#38bdf8"
        lineWidth={1}
        transparent
        opacity={0.55}
      />
      <LabelBadge3D
        position={[xRight + 0.06, 0, D / 2]}
        text={`H: ${height} mm${rackUnits ? ` (${rackUnits}U)` : ''}`}
        tone="cyan"
        heightScale={0.028}
      />

      {/* Depth line (left bottom depth edge) */}
      <Line
        points={[
          [xLeft, -H / 2, -D / 2],
          [xLeft, -H / 2, D / 2],
        ]}
        color="#8b5cf6"
        lineWidth={1.6}
      />
      <Line
        points={[
          [-W / 2, -H / 2, -D / 2],
          [xLeft - 0.04, -H / 2, -D / 2],
        ]}
        color="#8b5cf6"
        lineWidth={1}
        transparent
        opacity={0.55}
      />
      <Line
        points={[
          [-W / 2, -H / 2, D / 2],
          [xLeft - 0.04, -H / 2, D / 2],
        ]}
        color="#8b5cf6"
        lineWidth={1}
        transparent
        opacity={0.55}
      />
      <LabelBadge3D
        position={[xLeft - 0.06, -H / 2, 0]}
        text={`D: ${depth} mm`}
        tone="violet"
        heightScale={0.028}
      />
    </group>
  );
}
