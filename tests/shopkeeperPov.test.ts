import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { RIVALS } from '../src/engine/data';
import { keeperId, positionAt, seated } from '../src/ui/tabletop/pov/seats';
import { makeHand, makeKeeper } from '../src/ui/tabletop/pov/cast';

describe('Shopkeeper POV', () => {
  it('uses the S01–S08 identities for both display names and saved avatars', () => {
    const printed = ['Rosa', 'Uncle Benny', 'Ah Chen', 'Saleh', 'Raj', 'Kiki', 'Pak Din', 'Farah'];
    expect(RIVALS).toHaveLength(8);
    for (const { name, avatar } of RIVALS) {
      expect(keeperId(name)).toBe(printed.indexOf(name) + 1);
      expect(keeperId(avatar)).toBe(keeperId(name));
    }
  });

  it.each([2, 3, 4, 5, 6])('frames every rival above their own name at %i stalls', players => {
    const camera = new PerspectiveCamera(seated.fov, 16/9, .05, 38);
    camera.position.set(0, seated.height, seated.depth);
    camera.rotation.x = -seated.pitch;
    camera.updateMatrixWorld();
    let last = -960;
    for (let i = 0; i < players - 1; i++) {
      const { x, z, offset } = positionAt(i, players - 1);
      const projected = new Vector3(x, .97, z).project(camera);
      expect(projected.x * 960).toBeCloseTo(offset, 1);
      expect(Math.abs(projected.x)).toBeLessThan(.67);
      expect(projected.y).toBeGreaterThan(.48);
      expect(projected.y).toBeLessThan(.85);
      const half = players === 6 ? 126 : 155;
      expect(offset - last).toBeGreaterThan(half * 2);
      expect(960 + offset - half).toBeGreaterThan(256);
      expect(960 + offset + half).toBeLessThan(1638);
      last = offset;
    }
  });

  it('poses all eight puppets and both hands through public gestures', () => {
    for (let i = 1; i <= 8; i++) {
      const actor = makeKeeper(i);
      const parts = [actor.root, makeHand(i, -1), makeHand(i, 1)];
      for (const t of [0,.25,.5,.75,1]) {
        actor.pose(2*t, 2*t-1, t, t, 1-2*t);
        for (const part of parts) {
          part.updateMatrixWorld();
          part.traverse(child => expect(child.matrixWorld.elements.every(Number.isFinite)).toBe(true));
        }
      }
    }
  });
});
