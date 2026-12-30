// Match the printer's S numbers, including avatar keys used by existing saves.
import { printCard } from '../printIndex';

export function keeperId(avatar: string) {
  const file = printCard('shopkeeper', avatar);
  return Number(file.match(/\/s0([1-8])\.webp$/)?.[1] ?? 1);
}

export const seated = { height: 1.57, depth: 3.08, fov: 50, pitch: .405 };

// Equally spaced nameplates in screen space. Place the shoulders just behind
// the curved rim. Use the same projection for both the 3D and HTML layers.
export function positionAt(index: number, count: number) {
  const offset = (index - (count - 1) / 2) * [0, 0, 526, 446, 335, 268][count];
  const { height, depth, fov, pitch } = seated;
  const focal = 540 / Math.tan(fov * Math.PI / 360);
  let x = 0, z = 0;
  for (let i = 0; i < 8; i++) {
    z = -2.67 * Math.sqrt(1 - (x / 4.4) ** 2);
    x = offset * ((depth - z) * Math.cos(pitch) + (height - .97) * Math.sin(pitch)) / focal;
  }
  return { x, z, yaw: -Math.atan2(x, 4.6), offset };
}
