import {
  Color, DirectionalLight, Fog, HemisphereLight, Mesh, PCFSoftShadowMap, PerspectiveCamera, Scene, WebGLRenderer,
} from 'three';
import { C } from '../../palette';
import { makeGrip, makeHand, makeKeeper } from './cast';
import { makePasar } from './pasar';
import { positionAt, seated } from './seats';
import { counter } from './props';

const clamp = (v: number) => Math.max(-1, Math.min(1, v));
const bump = (age: number) => age >= 1 || age < 0 ? 0 : Math.sin(Math.PI * age) ** 2;
const ease = (from: number, to: number, f: number) => Math.abs(to-from) < .0004 ? to : from + (to-from) * f;

// A separate, optional stage under the interactive tabletop. It is deliberately
// limited to visible seats, pieces and receipts: there is no engine state here.
export function createMarket(canvas: HTMLCanvasElement, stage: HTMLElement, fallback: (error: unknown) => void) {
  const scene = new Scene();
  scene.background = new Color(C.c_ffe1d4);
  scene.fog = new Fog(C.c_5b4022, 5.95, 16);
  const camera = new PerspectiveCamera(seated.fov, 16 / 9, .05, 38);
  const key = new DirectionalLight(C.c_fff3dc, 2.18);
  key.position.set(-3, 5, 3.3);
  key.castShadow = true;
  Object.assign(key.shadow.camera, {left:-4, right:4, bottom:-4, top:4, near:.5, far:14});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = .011;
  key.shadow.bias = -.00025;
  key.shadow.intensity = .7;
  const rim = new DirectionalLight(C.c_fbe3b0, 2.25);
  rim.position.set(2.5, 3, -4.5);
  const sky = new HemisphereLight(C.c_fffaf0, C.c_d9b48a, 1.36);
  let frame = 0, disposed = false, last = 0, elapsed = 0;
  function request() {
    if (!frame && !disposed && !document.hidden) frame = requestAnimationFrame(render);
  }
  const table = counter(request);
  const hands = ([-1, 1] as const).map(side => makeHand(Number(stage.dataset.self), side));
  table.fore.add(makeGrip(Number(stage.dataset.self)));
  camera.add(...hands, table.fore);
  scene.add(key, sky, rim, camera, makePasar(), table.root);
  const players = Array.from(stage.querySelectorAll<HTMLElement>('.pc-other'));
  const cast = players.map((el,i) => {
    const { x, z, yaw } = positionAt(i, players.length);
    const keeper = makeKeeper(Number(el.dataset.keeper));
    keeper.root.position.set(x, 0, z);
    keeper.root.rotation.y = yaw;
    keeper.root.traverse(part => {
      if (part instanceof Mesh) part.castShadow = part.receiveShadow = true;
    });
    scene.add(keeper.root);
    const book = table.book(x - Math.sin(-yaw) * .98, z + Math.cos(yaw) * .98, yaw * .7);
    return { keeper, book, x, seat:el.querySelector<HTMLElement>('[data-stall]')?.dataset.stall,
      look:0, lean:0, joy:0, paid:false, active:false, count:0, reachAt:-10, leaves:[] as HTMLImageElement[] };
  });
  const renderer = new WebGLRenderer({canvas, antialias:stage.dataset.quality !== 'low', alpha:false});
  renderer.shadowMap.type = PCFSoftShadowMap;
  const signal = new AbortController();
  const opts = { signal:signal.signal };
  let reduced = false, lite = false, looking = false, opening = false;
  let blend = 0, pan = 0, pitch = 0, aimX = 0, aimY = 0;
  let reachAt = -10, reachX = 0, bellAt = -10, target = 0;
  let width = 0, height = 0, sale = false;
  function fit() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(lite ? .75 : 1.35, window.devicePixelRatio || 1, 2160 / rect.width);
    const w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr);
    if (!w || !h || (w === width && h === height)) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    width = w;
    height = h;
    camera.updateProjectionMatrix();
    request();
  }

  function sync() {
    const phase = stage.dataset.phase;
    reduced = stage.dataset.motion === 'reduced';
    lite = stage.dataset.quality === 'low';
    renderer.shadowMap.enabled = !lite;
    if (looking !== !!stage.dataset.panorama) aimX = aimY = 0;
    looking = !!stage.dataset.panorama;
    if (opening !== !!stage.querySelector('.pc-other .pc-opened')) {
      opening = !opening;
      bellAt = opening ? elapsed : -10;
    }
    target = 0;
    sale = opening && !!stage.querySelector('[data-paid]');
    const placed = stage.querySelectorAll<HTMLElement>('[data-zone="offer"]');
    const seats = stage.querySelectorAll<HTMLElement>('.pc-other');
    cast.forEach((who,i) => {
      const el = seats[i];
      if (!el) return;
      who.active = el.classList.contains('pc-turn') && (phase === 'buy' || phase === 'stall');
      who.paid = opening && !!el.querySelector('[data-paid]');
      if (who.active || who.paid) target = who.x;
      const n = phase === 'buy' ? el.querySelectorAll('[data-zone="bought"]').length :
        phase === 'stall' ? Array.from(placed).filter(piece => piece.dataset.owner === who.seat).length : 0;
      if (n > who.count && last) who.reachAt = elapsed;
      who.count = n;
      who.leaves = Array.from(el.querySelectorAll<HTMLImageElement>('.pc-other-book img'));
      who.book(who.leaves, 0);
    });
    table.sync(stage);
    fit();
    request();
  }

  function draw(now:number) {
    frame = 0;
    if (disposed || document.hidden) return;
    if (!reduced && last && now - last < (lite ? 1000 / 24 : 1000 / 60) - 1) { request(); return; }
    const dt = Math.min(.1, (now-last) * .001);
    last = now;
    if (!reduced) elapsed += dt;
    const time = reduced ? 0 : elapsed;
    const f = reduced ? 1 : 1 - Math.exp(-dt * 10);
    blend = ease(blend, +looking, f);
    const glance = target * .014;
    pan = ease(pan, reduced ? 0 : aimX * (.012 + .235 * blend) + glance * blend, f);
    pitch = ease(pitch, reduced ? 0 : aimY * (.007 + .084 * blend), f);
    const bell = reduced ? 0 : bump((time - bellAt) / .55);
    camera.position.set(pan * .3, seated.height + (reduced ? 0 : .004 * Math.sin(time * 1.3)), seated.depth - .34 * blend);
    camera.rotation.set(-seated.pitch + .181 * blend - pitch - .014 * bell, -pan, 0, 'YXZ');
    const zoom = 1 + blend * (cast.length < 4 ? .2 : .055);
    if (camera.zoom !== zoom) { camera.zoom = zoom; camera.updateProjectionMatrix(); }
    const stretch = reduced ? 0 : bump((time-reachAt) / .58);
    table.details.visible = table.fore.visible = blend > .15;
    table.fore.position.set(-.472, -.47 + .201 * blend + .004 * Math.sin(time * 1.7), -1.06);
    table.fore.rotation.set(-.16, .24, .085 + .012 * Math.cos(time * 1.3));
    table.fore.scale.setScalar(blend * .856);
    hands[0].visible = blend < .25;
    hands.forEach((hand, i) => {
      const side = i ? 1 : -1;
      const reach = i ? stretch : 0;
      const depth = 1.29 + reach * .29;
      const edge = Math.tan(seated.fov * Math.PI / 360) * camera.aspect * depth;
      hand.scale.setScalar(.86 - blend * .07);
      hand.position.set(side * (edge * .90 * (1-blend) + .581 * blend) - reach * (.75 - reachX * .44),
        -.231 - blend * .167 + .07 * reach - .04 * bell + .004 * Math.sin(time * 1.7 + i), -depth);
      hand.rotation.set(-.29 + blend * .17 + .44 * reach,
        side * (.5 + .16 * reach), side * (-.22 - .07 * blend));
    });
    for (const who of cast) {
      const reach = reduced ? 0 : bump((time-who.reachAt) / .73);
      who.lean = ease(who.lean, +who.active, f);
      who.joy = ease(who.joy, who.paid ? 1 : sale ? -.19 : 0, f);
      who.look = ease(who.look, clamp((target - who.x * .18) * .42), f);
      who.keeper.pose(time, who.look, who.lean, reach, who.joy);
      if (blend > .15) who.book(who.leaves, bell);
    }
    renderer.render(scene,camera);
    if (!reduced) request();
  }
  function render(now: number) {
    try { draw(now); } catch (error) { fallback(error); }
  }
  stage.addEventListener('pointermove', e => {
    if (reduced) return;
    const box = stage.getBoundingClientRect();
    aimX = clamp((e.clientX-box.left) / box.width * 2 - 1);
    aimY = clamp((e.clientY-box.top) / box.height * 2 - 1);
  }, opts);
  stage.addEventListener('keydown', e => {
    if (!looking || reduced) return;
    if (e.key === 'ArrowLeft') aimX = clamp(aimX - .25);
    if (e.key === 'ArrowRight') aimX = clamp(aimX + .25);
    if (e.key === 'ArrowUp') aimY = clamp(aimY - .25);
    if (e.key === 'ArrowDown') aimY = clamp(aimY + .25);
    if (e.key === 'Home') aimX = aimY = 0;
  }, opts);
  stage.addEventListener('pointerleave', () => { aimX = aimY = 0; }, opts);
  stage.addEventListener('click', e => {
    const button = (e.target as Element).closest('.pc-bins button:enabled,.pc-tray:enabled,.pc-tile:enabled,.pc-confirm:enabled');
    if (!button || reduced) return;
    const box = button.getBoundingClientRect();
    reachX = clamp((box.x + box.width / 2) / window.innerWidth * 2 - 1);
    reachAt = elapsed;
    request();
  }, opts);
  document.addEventListener('visibilitychange', request, opts);
  canvas.addEventListener('webglcontextlost', fallback, opts);
  const observer = new MutationObserver(sync);
  observer.observe(stage, {subtree:true, childList:true, attributes:true,
    attributeFilter:['src','class','data-panorama','data-motion','data-quality','data-paid','data-phase']});
  const resize = new ResizeObserver(fit);
  resize.observe(canvas);
  sync();
  return () => {
    disposed = true;
    signal.abort();
    cancelAnimationFrame(frame);
    observer.disconnect();
    resize.disconnect();
    table.dispose();
    scene.traverse(part => {
      if (!(part instanceof Mesh)) return;
      part.geometry.dispose();
      for (const material of Array.isArray(part.material) ? part.material : [part.material]) material.dispose();
    });
    key.shadow.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
