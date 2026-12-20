/**
 * Three.js adapter entry for Anime.js v4/v5.
 * Uses `animejs/adapters/three` to drive Object3D transforms, InstancedMesh,
 * and plain proxy objects synced inside React Three Fiber useFrame hooks.
 */
export { threeAdapter, getInstances, commitChanges } from 'animejs/adapters/three';
export { animate, createTimeline, createTimer, ANIME_EASES, ANIME_DURATIONS, stagger } from './index';
