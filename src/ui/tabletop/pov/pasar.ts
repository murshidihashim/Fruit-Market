// Static scenery behind the seats. The same market is visible from every stall.
// Batch the tiny objects at construction, so the street costs three draw calls.
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry,
  Euler, Float32BufferAttribute, Group, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  SphereGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C } from '../../palette';

export function makePasar(): Group {
  const street = new Group();
  street.name = 'Pasar';
  const solid: BufferGeometry[] = [], light: BufferGeometry[] = [], glow: BufferGeometry[] = [];
  const block = new BoxGeometry();
  const ball = new SphereGeometry(1, 9, 6);
  const round = new CylinderGeometry(1, 1, 1, 16);
  const tint = new Color();
  const matrix = new Matrix4(), rotation = new Euler(), scale = new Vector3();
  // The little variations stay fixed across seat swaps, with no dependency on game RNG.
  let seed = 19;
  function jitter() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647 - .5;
  }

  function stamp(part: BufferGeometry, colour: string, x: number, y: number, z: number,
    w: number, h: number, d: number, angle = 0, pitch = 0, batch = solid) {
    matrix.makeRotationFromEuler(rotation.set(pitch, 0, angle, 'ZYX'))
      .scale(scale.set(w, h, d)).setPosition(x, y, z);
    const copy = new BufferGeometry().copy(part).applyMatrix4(matrix);
    tint.set(colour);
    const pixels = new Float32Array(copy.attributes.position.count * 3);
    for (let i = 0; i < pixels.length; i += 3) tint.toArray(pixels, i);
    copy.setAttribute('color', new BufferAttribute(pixels, 3));
    batch.push(copy);
  }
  function box(colour: string, x: number, y: number, z: number, w: number, h: number, d: number,
    angle = 0, pitch = 0) {
    stamp(block, colour, x, y, z, w, h, d, angle, pitch);
  }

  function plant(x: number, y: number, z: number, size: number) {
    // Cluster leaves from a common root, with the leaf tips leaning out over the verandah.
    for (let i = -5; i <= 5; i++) {
      const angle = i * .32 + jitter() * .35;
      const r = size * (.38 + jitter() * .19);
      const shade = i % 2 ? C.c_2f6b3a : i % 3 ? C.c_5f8f3a : C.c_6f9a3c;
      stamp(ball, shade, x - Math.sin(angle) * r, y + Math.cos(angle) * r,
        z + jitter() * size * .27, size * .118, r * 1.35, size * .064, angle, .44 * jitter());
    }
  }

  // Five-foot way, high transoms, paired wooden shutters and tiled eaves.
  box(C.c_3a2418, 0, -1.44, -7, 32, .17, 14);
  box(C.c_112f30, 0, 3, -12, 36, 17, .5);
  const shopStart = solid.length;
  for (let i = -2; i <= 2; i++) {
    const x = i * 5.8 - .55, z = -9.65 + (i % 2) * .42;
    const plaster = i === 0 ? C.c_c48a5f : i % 2 ? C.c_2f7f7a : C.c_d7c49e;
    box(plaster, x, 4.83, z, 5.8, 6, 1);
    box(C.c_1f5753, x, .14, z, 5.8, 3.48, .95);
    box(C.c_112f30, x, .15, z + .51, 4.82, 3.32, .09);
    for (let j = -1; j <= 1; j++) {
      const wx = x + 1.7 * j;
      box(C.c_eab679, wx, 3.78, z + .5, 1.46, 2.57, .24);
      box(C.c_112f30, wx, 3.78, z + .6, 1.23, 2.34, .13);
      box(C.c_8e5734, wx, 2.49, z + .58, 1.58, .13, .44);
      box(C.c_f0b33a, wx, 4.6, z + .68, 1.1, .36, .03);
      for (const s of [-1, 1]) {
        box(C.c_1f5753, wx + s * .22, 4.6, z + .72, .047, .43, .045, s * .63);
        box(C.c_00675c, wx + s * .29, 3.5, z + .7, .55, 1.72, .13);
        for (let k = 0; k < 8; k++) {
          box(C.c_2f7f7a, wx + s * .29, 2.86 + k * .18, z + .78, .43, .12, .06, 0, -.32);
        }
      }
    }
    for (const s of [-1, 1]) {
      box(plaster, x + s * 2.6, .33, z + 1.11, .4, 3.42, .46);
      box(C.c_d9b48a, x + s * 2.6, 1.69, z + 1.1, .58, .24, .68);
    }
    box(C.c_5e3622, x, 1.92, z + .98, 5.8, .25, 1.32);
    box(C.terracotta, x, 2.18, z + 1.02, 5.8, .23, 1.46, 0, .26);
    for (let k = 0; k < 19; k++) {
      stamp(round, C.c_b14f32, x + (k - 9) * .305, 2.28, z + 1, .095, 1.53, .095, 0, 1.83);
    }
  }
  // Across the lane the shophouses sit below the raised market platform.
  for (const part of solid.slice(shopStart)) part.translate(0, -1.74, 0);

  const apple = [C.tApple, C.c_d6453b, C.tAppleDark], mango = [C.tMango, C.c_e7a73a, C.xBargain];
  const melon = [C.xMelonDark, C.c_2f7a35, C.xLedger];
  function crate(x: number, y: number, z: number, fruit: string[]) {
    box(C.c_5b3a24, x, y, z, 1.37, .43, .95);
    for (let i = -1; i <= 1; i++) {
      box(i ? C.c_b9824e : C.c_9a6040, x, y + i * .17, z + .48, 1.42, .13, .07, jitter() * .018);
    }
    for (const s of [-1, 1]) {
      box(C.c_8e5734, x + s * .635, y, z + .52, .13, .53, .09);
      box(C.c_cf9d64, x + s * .65, y + .22, z, .1, .1, 1.05);
    }
    const n = fruit === melon ? 3 : 5;
    for (let row = 0; row < 3; row++) {
      const count = n - row;
      for (let k = 0; k < count; k++) {
        const fx = x + (k - (count - 1) * .5) * 1.23 / n + jitter() * .048;
        const fy = y + .24 + row * .153 + jitter() * .054, fz = z + .33 - row * .24;
        const colour = fruit[Math.floor((jitter() + .5) * fruit.length)];
        const radius = .63 / n;
        stamp(ball, colour, fx, fy, fz, radius, radius * (fruit === apple ? 1 : 1.23), radius, jitter() * .88);
        if (fruit === melon) {
          for (const s of [-1, 1]) {
            stamp(ball, C.c_6f9a3c, fx + s * .078, fy, fz + .129, .03, .221, .07, s * .07);
          }
        } else if (k % 2 === 0) {
          stamp(ball, C.c_3f7a34, fx + .048, fy + radius, fz + .045, .043, .098, .033, -.93);
        }
      }
    }
  }

  function stall(x: number, y: number, z: number, stripe: string, trim: string, fruit: string[][]) {
    // Deep shadow inside the stall with staggered shelves behind the produce.
    box(C.c_112f30, x, .96, z - 2.35, 6.27, 4.65, .35);
    for (let i = -6; i <= 6; i++) {
      box(C.c_1f5753, x + i * .475, 1, z - 2.15, .445, 4.38, .12);
    }
    for (let i = 0; i < 2; i++) {
      box(C.c_5b3a24, x, y - 1.74 + i * .68, z - 1.82, 6.13, .13, .59);
    }
    for (const s of [-1, 1]) {
      const pole = x + 2.91 * s;
      box(C.c_5b3a24, pole, y * .5 - .67, z - .65, .22, y + 1.34, .25);
      box(C.c_9a6040, pole, y * .5 - .67, z - .51, .12, y + 1.34, .04);
      box(C.c_6e4129, pole - .34 * s, y - .55, z - .72, .145, 1.16, .19, -.8 * s);
    }
    box(C.c_3a2418, x, y - .17, z - .62, 6.14, .2, .32);
    box(C.c_00675c, x, -1.04, z - .65, 6.22, .72, 1.34);
    box(C.c_8e5734, x, -.62, z - .64, 6.28, .2, 1.54);
    box(C.c_2f7f7a, x, -.84, z + .03, 6.28, .16, .1);
    for (let k = 0; k < 4; k++) crate(x + (k - 1.5) * 1.49, -.3, z - .45, fruit[k]);

    // The valance is constructed stripe by stripe with a rolled, scalloped hem.
    const width = 6.45 / 13;
    for (let k = -6; k <= 6; k++) {
      const fx = x + k * width, colour = k % 2 ? trim : stripe;
      box(colour, fx, y + .43, z - 1.32, width, .13, 2.91, 0, .325);
      box(colour, fx, y - .14, z, width, .33, .135);
      stamp(round, colour, fx, y - .28, z, width / 2, .135, .215, 0, Math.PI / 2);
      stamp(round, colour, fx, y + .01, z + .026, .078, width, .078, Math.PI / 2);
    }
  }

  stall(-5.04, 1.49, -4.95, C.c_c65a3a, C.c_e6cfa2, [mango, melon, apple, mango]);
  stall(4.65, 1.32, -5.38, C.c_00675c, C.c_9fcdbd, [melon, mango, apple, melon]);
  plant(-2.63, 1.96, -6.61, 1.62);
  plant(2.49, 1.87, -6.9, 1.98);
  plant(5.63, 1.95, -6.6, 1.24);
  for (const x of [-1.68, 1.52, -5.99, 6.29]) {
    const z = x < 0 ? -4.85 : -5.17;
    stamp(round, C.c_8f3d26, x, -.68, z, .4, 1.1, .4);
    stamp(round, C.c_b14f32, x, -.13, z, .48, .2, .48);
    plant(x, -.08, z, x < 0 ? 1.48 : 1.11);
  }
  // Low-hanging fruit at the edge of the stall, tied in hands to a beam.
  for (const x of [-4.12, -3.75, 5.54]) {
    const z = x < 0 ? -5.48 : -6.04;
    const top = .86 + jitter() * .2;
    box(C.c_5b3a24, x, top + .4, z, .031, 1.02, .031);
    for (let k = 0; k < 3; k++) {
      for (let j = -1; j <= 1; j++) {
        stamp(ball, k === 2 ? C.c_e7a73a : C.c_f2d77e, x + j * .114,
          top - k * .15, z - .069 * Math.abs(j), .078, .169, .09, j * .56);
      }
    }
  }

  // Hand-strung bulbs. Soft additive discs brighten the air without extra point lights.
  function bulb(x: number, y: number, z: number) {
    stamp(round, C.c_3a2418, x, y - .08, z, .042, .164, .042);
    stamp(round, C.c_b07f27, x, y - .158, z, .063, .076, .063);
    stamp(ball, C.c_fff2c2, x, y - .26, z, .097, .115, .097, 0, 0, light);
    const halo = new BufferGeometry();
    const v = [x, y - .26, z + .024], colors: number[] = [], indices: number[] = [];
    tint.set(C.c_f0a23a);
    colors.push(tint.r, tint.g, tint.b, .94);
    for (let ring = 0; ring < 3; ring++) {
      const r = [.086, .196, .44][ring];
      for (let j = 0; j < 16; j++) {
        const a = Math.PI * j / 8;
        v.push(x + r * Math.cos(a), y - .26 + r * Math.sin(a), z + .024);
        colors.push(tint.r, tint.g, tint.b, [.56, .136, 0][ring]);
        const p = ring * 16 + j + 1, q = ring * 16 + (j + 1) % 16 + 1;
        if (ring === 0) indices.push(0, p, q);
        else indices.push(p - 16, p, q, q, q - 16, p - 16);
      }
    }
    halo.setAttribute('position', new Float32BufferAttribute(v, 3));
    halo.setAttribute('color', new Float32BufferAttribute(colors, 4));
    halo.setIndex(indices);
    glow.push(halo);
  }
  function festoon(height: number, depth: number, sag: number, interval: number) {
    const cord = (x: number) => height + sag * (x - .38) ** 2;
    for (let k = -16; k <= 16; k++) {
      const x = (k + 1) * interval;
      const dy = cord(x + interval) - cord(x);
      box(C.c_2b2420, x + interval / 2, cord(x) + dy / 2, depth, Math.hypot(interval, dy) + .005,
        .021, .027, Math.atan2(dy, interval));
      if (k % 2 === 0) bulb(x, cord(x), depth);
    }
  }
  festoon(1.62, -4.46, .009, .44);
  festoon(2.69, -7.4, .022, .6);

  function assemble(parts: BufferGeometry[], material: MeshLambertMaterial | MeshBasicMaterial) {
    const mesh = new Mesh(mergeGeometries(parts), material);
    street.add(mesh);
    for (const g of parts) g.dispose();
  }
  assemble(solid, new MeshLambertMaterial({ vertexColors: true, color:C.c_d9b48a }));
  assemble(light, new MeshBasicMaterial({ vertexColors: true, fog: false }));
  assemble(glow, new MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true,
    blending: AdditiveBlending, depthWrite: false }));
  for (const g of [block, round, ball]) g.dispose();
  return street;
}
