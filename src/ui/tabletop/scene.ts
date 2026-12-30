// Only the projected HTML for the current seat is an input to this renderer. The renderer
// has no game, private state, card identifiers, hit testing or action dispatch of its own.
import {
  BufferGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, HemisphereLight,
  InstancedMesh, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D,
  OrthographicCamera, PlaneGeometry, Scene, SRGBColorSpace, TorusGeometry, WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { C } from '../palette';
import { drawTimber } from './timber';
import { travel } from '../motion';
import { planMoves, pose, type Motion, type Tile, type Zone } from './pieceMotion';

const tilt = Math.PI / 10;
const cos = Math.cos(tilt);
const sin = Math.sin(tilt);
const designHeight = 1080;
const fruit = {
  watermelon: { sides: 3, width: 20.66, lift: 2.7284 },
  grape:      { sides: 4, width: 18,    lift: 0 },
  mango:      { sides: 5, width: 18.86, lift: 0.749 },
  apple:      { sides: 6, width: 20,    lift: 0 },
};
type Fruit = keyof typeof fruit;
function isFruit(name: string | undefined): name is Fruit {
  return !!name && Object.prototype.hasOwnProperty.call(fruit, name);
}

function texture(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const image = document.createElement('canvas');
  image.width = w;
  image.height = h;
  const ctx = image.getContext('2d');
  if (!ctx) throw new Error('The table surface could not be drawn.');
  paint(ctx);
  const map = new CanvasTexture(image);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function contact(round: boolean) {
  return texture(256, 256, (ctx) => {
    ctx.fillStyle = C.c_3a2418;
    // Nested footprints soften the shadow without real-time depth passes.
    for (let i = 0; i < 32; i++) {
      ctx.globalAlpha = i < 15 ? .006 : .027;
      ctx.beginPath();
      if (round) ctx.arc(128, 128, 126 - i, 0, 2 * Math.PI);
      else ctx.roundRect(i, i, 256 - i * 2, 256 - i * 2, 38 - i);
      ctx.fill();
    }
  });
}

// Paint the polygon's footprint once in millimetres. It shares the counter's rotation
// axis, including on the triangular and pentagonal pieces whose origins are off centre.
const footprint = 32;
function pieceContact(name: Fruit) {
  const { sides, lift } = fruit[name];
  const radius = (9 - lift) / Math.cos(Math.PI / sides);
  return texture(256, 256, (ctx) => {
    ctx.translate(128, 128);
    ctx.scale(256 / footprint, 256 / footprint);
    ctx.fillStyle = C.c_3a2418;
    for (let i = 0; i < 32; i++) {
      const r = radius + (15 - i) * .11;
      ctx.beginPath();
      for (let k = 0; k < sides; k++) {
        const a = ((k * 2 + 1) / sides) * Math.PI;
        ctx.lineTo(Math.sin(a) * r, Math.cos(a) * r);
      }
      ctx.globalAlpha = .026 * Math.sin((i + .5) * Math.PI / 32);
      ctx.fill();
    }
  });
}

type Batch = InstancedMesh<BufferGeometry, Material>;

export function createScene(canvas: HTMLCanvasElement, root: HTMLElement, backdrop: HTMLCanvasElement, lost: () => void) {
  // Render the wood and card edges once behind the HTML. The same WebGL context
  // then draws only the counters above the printed faces, including in transit.
  const backing = backdrop.getContext('2d');
  if (!backing) throw new Error('The tabletop background could not be drawn.');
  const renderer = new WebGLRenderer({
    canvas, alpha: true, antialias: root.dataset.quality !== 'low', powerPreference: 'low-power',
  });
  const world = new Scene();
  const camera = new OrthographicCamera(-960, 960, 540, -540, 1, 6000);
  camera.position.set(0, -2000 * sin, 2000 * cos);
  camera.lookAt(0, 0, 0);
  const key = new DirectionalLight(C.c_fffaf0, 2.04);
  key.position.set(-.68, .77, 1.55);
  const fill = new HemisphereLight(C.c_ffffff, C.c_eadcbd, 1.46);
  fill.position.set(0, 0, 1);
  world.add(key, fill);

  const grain = texture(2048, 1152, drawTimber);
  const soft = contact(false);
  const spot = contact(true);
  const ground = new Mesh(new PlaneGeometry(), new MeshBasicMaterial({ map: grain }));
  ground.position.z = -1;
  world.add(ground);
  const dummy = new Object3D();
  const color = new Color();
  const batches: Batch[] = [];
  function batch(geometry: BufferGeometry, mat: Material, limit: number): Batch {
    const mesh = new InstancedMesh(geometry, mat, limit);
    mesh.frustumCulled = false;
    mesh.count = 0;
    batches.push(mesh);
    world.add(mesh);
    return mesh;
  }
  const finish = new MeshStandardMaterial({ roughness: .61 });
  const maple = new MeshStandardMaterial({ map: grain, roughness: .72 });
  const satin = new MeshStandardMaterial({ vertexColors: true, roughness: .55 });
  const metal = new MeshStandardMaterial({ metalness: .36, roughness: .29 });
  const paper = batch(new RoundedBoxGeometry(1, 1, .12, 2, .052).scale(1, 1, 1 / .12), finish, 256);
  const board = batch(new RoundedBoxGeometry(4, 1, .18, 1, .048).scale(.25, 1, 1 / .18), maple, 320);
  const circle = batch(new CylinderGeometry(.5, .5, 1, 48).rotateX(Math.PI / 2), finish, 192);
  const ring = batch(new TorusGeometry(.41, .085, 8, 20).rotateY(1.1), metal, 64);
  const shadow = (map: CanvasTexture) => batch(new PlaneGeometry(),
    new MeshBasicMaterial({ transparent: true, depthWrite: false, map }), 400);
  const cast = shadow(soft);
  const contactSpot = shadow(spot);
  const objects = new Map<Fruit, { body: Batch; shade: Batch; map: CanvasTexture }>();
  const abort = new AbortController();
  let closed = false;
  let frame = 0;
  let motions: Motion[] = [];
  let previous: Parameters<typeof planMoves>[0];
  let scenery = '';
  let viewer = root.dataset.viewer;
  let pixelRatio = 0;
  let projectionWidth = 0;
  let screenScale = 1;
  let screenWidth = 0;
  let screenHeight = 0;
  let layout = '';
  const furniture = batches.slice();
  const moving: Batch[] = [];
  function drawFurniture() {
    if (!backing) return;
    ground.visible = !root.dataset.pov;
    backing.clearRect(0, 0, backdrop.width, backdrop.height);
    for (const b of moving) b.visible = false;
    for (const b of furniture) {
      b.visible = b.count > 0;
      b.instanceMatrix.needsUpdate = true;
      if (b.instanceColor) b.instanceColor.needsUpdate = true;
    }
    renderer.render(world, camera);
    backing.drawImage(canvas, 0, 0);
    ground.visible = false;
    for (const b of furniture) b.visible = false;
  }
  function blank(b: Batch) {
    // Wipe previous viewer matrices, including unused instances in a shrinking row.
    b.instanceMatrix.array.fill(0, 0, b.count * 16);
    b.count = 0;
  }
  function clear() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    for (const b of batches) blank(b);
    previous = undefined;
    backing?.clearRect(0, 0, backdrop.width, backdrop.height);
    scenery = '';
    layout = '';
    motions = [];
    renderer.clear();
  }
  function onLost() {
    if (closed) return;
    clear();
    lost();
  }
  canvas.addEventListener('webglcontextlost', onLost);

  // Inverse projection for the fixed 18° camera. At this height the projected centre lands
  // exactly on the corresponding HTML anchor. Keep all measurements in design pixels.
  function instance(b: Batch, x: number, y: number, z: number, w: number, h: number, d: number,
    tint?: string, angle = 0, flat = true) {
    if (b.count >= b.instanceMatrix.count) return;
    dummy.position.set(x - projectionWidth / 2, (designHeight / 2 - y - z * sin) / cos, z);
    dummy.scale.set(w, flat ? h / cos : h, d);
    dummy.rotation.z = angle;
    dummy.updateMatrix();
    b.setMatrixAt(b.count, dummy.matrix);
    if (tint) b.setColorAt(b.count, color.set(tint));
    b.count++;
  }
  function base(el: HTMLElement, x: number, y: number, w: number, h: number, angle: number) {
    const type = el.dataset.wood;
    if (root.dataset.pov && (type === 'card' || el.closest('.pc-other'))) return;
    const unit = Math.min(w, h);
    const disc = type === 'coin' || type === 'disc';
    if (!disc) instance(cast, x + 3, y + 6, 0, w * 1.19 + 8, h * 1.2 + 10, 1, undefined, angle);
    switch (type) {
      case 'coin':
      case 'disc':
        instance(contactSpot, x + 2, y + 4, 0, unit * 1.2, unit * 1.2, 1);
        instance(circle, x, y + 1, 22, unit, unit, unit * .16,
          el.dataset.color || (type === 'coin' ? C.c_b8833a : C.c_22605d));
        break;
      case 'card': {
        const thick = el.hasAttribute('data-stack') ? 22 : 4;
        instance(paper, x + .5, y + thick * .155, thick / 2, w + 1, h + 1, thick, C.c_e2d2b4, angle);
        if (thick > 4) for (let i = 0; i < 3; i++) {
          instance(paper, x + i * .3, y + i * 1.25, thick - i * 6, w, h, 2, C.tStock, angle);
        }
        break;
      }
      case 'rack':
      case 'tray': {
        const rack = type === 'rack';
        const lip = Math.min(11, h * .105, w * .075);
        instance(board, x, y + 2, 6, w, h, 12, C.c_c48a5f);
        instance(board, x, y, 12, w - lip * 1.1, h - lip * 1.8, 2, rack ? C.c_b9824e : C.c_fff8ec);
        if (rack) {
          const slots = el.dataset.slots === '10' ? 10 : 8;
          const stride = (w - lip * 2) / slots;
          for (let i = 0; i < slots; i++) {
            const dx = x + (i + .5 - slots / 2) * stride;
            instance(board, dx, y, 13.5, stride * .94, h - 2 * lip, 1, C.c_d9b48a);
          }
        }
        for (const direction of [-1, 1]) {
          instance(board, x, y + direction * (h - lip) * .5, 15, w, lip, 9,
            direction > 0 ? C.c_ffe1d4 : C.c_fbe3b0);
          instance(board, x + (w - lip * .65) * direction * .5, y, 14, lip * .65, h - lip, 10, C.rackLipLow);
        }
        break;
      }
      case 'book': {
        instance(paper, x, y + 3, 9, w, h, 18, C.c_1f5753);
        const leaf = w / 4.5;
        for (let i = 0; i < 4; i++) {
          const cx = x + (i - 1.5) * w * .236;
          instance(paper, cx, y + 1, 20, leaf, Math.min(h * .96, leaf * 1.2), 3, C.tStock);
          for (const side of [-1, 1]) {
            instance(ring, cx + side * leaf * .235, y - h * .46, 30, leaf * .14, leaf * .275, leaf * .12, C.slRivet);
          }
        }
      }
    }
  }
  function draw(now: number) {
    frame = 0;
    if (closed) return;
    if (root.dataset.covered === 'true' || viewer !== root.dataset.viewer) { clear(); return; }
    let animate = false;
    for (const b of moving) blank(b);
    for (const motion of motions) {
      const { name, x, y, size, angle, hop, moving: airborne } = pose(motion, now);
      const b = objects.get(name);
      if (!b || size < .1) continue;
      const { lift, width } = fruit[name];
      const mm = size / Math.max(width, 18 * cos + 7.7 * sin);
      const scale = 1000 * mm;
      // X/Y are measured about the assembled rotation axis. Asymmetric pieces have a
      // slightly higher origin than the centre of their bounding rectangle.
      const centre = y + mm * (3.85 * sin + lift * cos);
      const span = mm * footprint;
      instance(b.shade, x + size * .045, centre + size * .035, 24, span, span, 1, undefined, angle, false);
      instance(b.body, x, centre - hop, 25 + hop,
        scale, scale, scale, undefined, angle, false);
      if (airborne) animate = true;
    }
    for (const b of moving) {
      b.visible = b.count > 0;
      b.instanceMatrix.needsUpdate = true;
      if (b.instanceColor) b.instanceColor.needsUpdate = true;
    }
    renderer.render(world, camera);
    if (animate) frame = requestAnimationFrame(draw);
  }
  function sync() {
    if (closed || renderer.getContext().isContextLost()) return;
    if (!root.isConnected || root.dataset.covered === 'true') { clear(); return; }
    if (viewer !== root.dataset.viewer) { clear(); viewer = root.dataset.viewer; }
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.height || !bounds.width) { clear(); return; }
    const dpr = Math.min(root.dataset.quality === 'low' ? .85 : 1.5, window.devicePixelRatio || 1);
    const resize = bounds.width !== screenWidth || bounds.height !== screenHeight;
    if (pixelRatio !== dpr || resize) {
      layout = '';
      scenery = '';
      pixelRatio = dpr;
      screenWidth = bounds.width;
      screenHeight = bounds.height;
      renderer.setDrawingBufferSize(Math.round(bounds.width), Math.round(bounds.height), dpr);
      backdrop.width = canvas.width;
      backdrop.height = canvas.height;
      screenScale = designHeight / bounds.height;
      projectionWidth = bounds.width * screenScale;
      camera.left = -projectionWidth / 2;
      camera.right = projectionWidth / 2;
      camera.updateProjectionMatrix();
      ground.scale.set(projectionWidth + 2, (designHeight + 4) / cos, 1);
    }
    // The observer also sees clock, menu, hover, price and text changes. They leave
    // these shapes in place, so keep the current canvas (and any pending movement).
    const anchors: { el: HTMLElement; x: number; y: number; w: number; h: number; angle: number }[] = [];
    const { phase = '', day = '' } = root.dataset;
    const returns = root.querySelector<HTMLElement>('[data-returns]')?.dataset.returns;
    const signature: unknown[] = [root.dataset.pov, objects.size, root.dataset.motion, phase, day, returns];
    const background: unknown[] = [root.dataset.pov];
    for (const el of root.querySelectorAll<HTMLElement>('[data-wood], [data-piece], [data-stall]')) {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (!r.width || !r.height || el.closest('[hidden], [data-covered="true"]') ||
          style.visibility === 'hidden') continue;
      const x = (r.left - bounds.left + r.width / 2) * screenScale;
      const y = (r.top - bounds.top + r.height / 2) * screenScale;
      let w = r.width * screenScale;
      let h = r.height * screenScale;
      let angle = 0;
      const { wood, piece, token, value, slots, color, stack } = el.dataset;
      // The projected bounds grow as a portrait is tilted. Keep the board under
      // the original trim and let CSS handle the moving face during a flip.
      if (wood && style.transform !== 'none') {
        const matrix = new DOMMatrixReadOnly(style.transform);
        if (!matrix.is2D) continue;
        if (wood === 'card' && matrix.b) {
          angle = -Math.atan2(matrix.b, matrix.a);
          w = el.offsetWidth;
          h = el.offsetHeight;
        }
      }
      if (wood) background.push(x, y, w, h, angle, wood, slots, color, stack);
      signature.push(x, y, w, h, angle, wood, piece, token, value, slots, color, stack, el.dataset.stall);
      anchors.push({ el, x, y, w, h, angle });
    }
    const current = JSON.stringify(signature);
    if (current === layout) return;
    layout = current;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    const reduced = resize || root.dataset.motion === 'reduced';
    const now = performance.now();
    const baseLayout = JSON.stringify(background);
    const rebuild = baseLayout !== scenery;
    if (rebuild) for (const b of furniture) blank(b);
    const tiles: Tile[] = [];
    const stalls = new Map<string, {x:number; y:number}>();
    for (const { el, x, y, w, h, angle } of anchors) {
      if (rebuild && el.dataset.wood) base(el, x, y, w, h, angle);
      if (el.dataset.stall) stalls.set(el.dataset.stall, { x, y });
      const name = el.dataset.piece;
      if (!isFruit(name)) continue;
      const sides = fruit[name].sides;
      const value = Number(el.dataset.value);
      if (!Number.isInteger(value) || value < 1 || value > sides) continue;
      const id = el.dataset.token;
      if (!id) continue;
      tiles.push({ id, name, x, y, size: Math.min(w, h), angle: (value - sides) * 2 * Math.PI / sides,
        zone: el.dataset.zone as Zone, owner: el.dataset.owner });
    }
    if (rebuild) {
      scenery = baseLayout;
      drawFurniture();
    }
    const next = { phase, day, tiles, stalls, returns: returns ? new Set(returns.split(' ')) : undefined };
    motions = planMoves(previous, next, motions, now, reduced ? 0 : travel());
    previous = next;
    draw(now);
  }

  // fruit.glb contains the four assembled, face-up PETG meshes, in metres. The vertices
  // retain the complete face inlays, omitting hidden printer cavities and back lettering.
  async function load() {
    const path = import.meta.env.BASE_URL + 'tabletop/models/fruit.glb';
    const result = await fetch(path, {signal: abort.signal});
    if (!result.ok) throw new Error('Could not load the fruit pieces.');
    const model = await new GLTFLoader().parseAsync(await result.arrayBuffer(), '');
    model.scene.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      for (const m of Array.isArray(part.material) ? part.material : [part.material]) m.dispose();
      if (closed || !isFruit(part.name)) { part.geometry.dispose(); return; }
      const body = batch(part.geometry, satin, 128);
      const map = pieceContact(part.name);
      const shade = shadow(map);
      moving.push(body, shade);
      objects.set(part.name, { body, shade, map });
    });
    if (closed) return;
    if (objects.size !== 4) throw new Error('Expected four assembled fruit pieces.');
    sync();
  }
  const observer = new ResizeObserver(sync);
  observer.observe(canvas);
  const afterTurn = (e: AnimationEvent) => {
    if (e.target instanceof HTMLElement && e.target.dataset.wood) sync();
  };
  root.addEventListener('animationend', afterTurn);
  root.addEventListener('animationcancel', afterTurn);
  window.addEventListener('resize', sync);
  sync();
  void load().catch((error: unknown) => {
    if (!closed) {
      console.warn('Fruit Market could not load the tabletop.', error);
      onLost();
    }
  });
  function dispose() {
    if (closed) return;
    closed = true;
    abort.abort();
    observer.disconnect();
    root.removeEventListener('animationend', afterTurn);
    root.removeEventListener('animationcancel', afterTurn);
    window.removeEventListener('resize', sync);
    canvas.removeEventListener('webglcontextlost', onLost);
    clear();
    const materials = new Set([finish, maple, satin, metal] as Material[]);
    for (const b of batches) {
      b.dispose();
      b.geometry.dispose();
      materials.add(b.material);
    }
    for (const material of materials) material.dispose();
    ground.material.dispose();
    ground.geometry.dispose();
    for (const texture of [grain, soft, spot]) texture.dispose();
    for (const { map } of objects.values()) map.dispose();
    renderer.dispose();
  }
  return { sync, dispose };
}
