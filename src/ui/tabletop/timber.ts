import { C } from '../palette';

// A fixed grain, independent of the game seed. Keep long fibres quiet under the printed stock.
export function drawTimber(ctx: CanvasRenderingContext2D) {
  ctx.save();
  let seed = 7418;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const light = ctx.createRadialGradient(378, 31, 10, 610, 275, 1850);
  light.addColorStop(0, C.c_fff3dc);
  light.addColorStop(.58, C.c_eadcbd);
  light.addColorStop(1, C.c_d9b48a);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 2048, 1152);
  for (let y = 0; y < 1152; y += .42 + random() * 1.3) {
    const swell = Math.sin(y * .028) * 8;
    const bend = Math.sin(y * .081) * 6;
    for (let j = 0; j < 7; j++) {
      const x = random() * 2600 - 700;
      const span = 35 + random() ** 2 * 1100;
      const height = (p: number) => y + swell * Math.sin(p * .007) + bend * Math.cos(p * .012);
      ctx.beginPath();
      ctx.moveTo(x, height(x));
      for (let dx = 22; dx < span; dx += 22) ctx.lineTo(x + dx, height(x + dx) + random() * .5);
      ctx.lineWidth = .4 + random() ** 3 * 1.65;
      ctx.globalAlpha = .018 + random() ** 2 * .055;
      ctx.strokeStyle = random() > .56 ? C.c_8e5b33 : C.c_ffffff;
      ctx.stroke();
    }
  }
  for (const y of [158, 844]) {
    ctx.globalAlpha = .22;
    ctx.fillStyle = C.c_7a4f2e;
    ctx.fillRect(0, y, 2048, 1.5);
    ctx.fillStyle = C.c_ffffff;
    ctx.fillRect(0, y + 2, 2048, 2);
  }
  ctx.restore();
}
