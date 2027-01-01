import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

const DOOR_URL = '/models/door/rollershutter_door_1k.gltf';
useGLTF.preload(DOOR_URL);

/** Poly Haven "Rollershutter Door" (CC0), set into the brick wall. Lives in the L01_BG group. */
export function RollerDoor({ x = -2.85, wallZ = -1.65, height = 2.5 }: { x?: number; wallZ?: number; height?: number }) {
  const { scene } = useGLTF(DOOR_URL);
  const { door, z } = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.receiveShadow = true;
        const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        list.forEach((m) => {
          if (m instanceof THREE.MeshStandardMaterial) m.color.multiplyScalar(0.55);
        });
      }
    });
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const s = size.y > 0.001 ? height / size.y : 1;
    clone.scale.setScalar(s);
    clone.position.set(-center.x * s, -box.min.y * s, 0);
    return { door: clone, z: wallZ + 0.02 - box.min.z * s };
  }, [scene, height, wallZ]);

  return (
    <group position={[x, 0, z]}>
      <primitive object={door} />
    </group>
  );
}
