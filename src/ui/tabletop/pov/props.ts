// Dress the physical counter with the game's printed assets. The only faces
// this layer receives are the images already shown by the player's own board.
import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  PlaneGeometry, Shape, ShapeGeometry, SRGBColorSpace, Texture, TorusGeometry,
} from 'three';
import { C } from '../../palette';
import { fruits, pieceImage } from '../assets';
import { drawTimber } from '../timber';

function paint(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const surface = document.createElement('canvas');
  surface.width = w;
  surface.height = h;
  const ctx = surface.getContext('2d');
  if (!ctx) throw Error('Missing canvas for the market.');
  draw(ctx);
  const map = new CanvasTexture(surface);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function corners() {
  const path = new Shape();
  path.moveTo(-.45, -.5);
  path.lineTo(.45, -.5).quadraticCurveTo(.5, -.5, .5, -.46);
  path.lineTo(.5, .46).quadraticCurveTo(.5, .5, .45, .5);
  path.lineTo(-.45, .5).quadraticCurveTo(-.5, .5, -.5, .46);
  path.lineTo(-.5, -.46).quadraticCurveTo(-.5, -.5, -.45, -.5);
  const card = new ShapeGeometry(path, 4);
  const uv = card.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + .5, uv.getY(i) + .5);
  return card;
}

export function counter(refresh: () => void) {
  const root = new Group(), details = new Group();
  const resources = new Set<Texture>();
  const keep = (t: Texture) => { resources.add(t); return t; };
  const timber = keep(paint(2048, 1152, drawTimber));
  const top = new Mesh(new CylinderGeometry(1, 1, .16, 128), new MeshLambertMaterial({
    map: timber, color: C.c_d9b48a,
  }));
  top.receiveShadow = true;
  top.scale.set(4.08, 1, 2.34);
  top.position.y = -.08;
  root.add(top, details);
  for (const r of [.917, .93, .99]) {
    const line = new Mesh(new TorusGeometry(r, r === .93 ? .006 : .002, 5, 120),
      new MeshLambertMaterial({ color: r === .93 ? C.c_ffc739 : C.c_7a4f2e }));
    line.rotation.x = -Math.PI / 2;
    line.scale.set(4.08, 2.34, 1);
    line.position.y = .002;
    root.add(line);
  }
  const shade = keep(paint(128, 128, ctx => {
    const g = ctx.createRadialGradient(64, 64, 1, 64, 64, 64);
    g.addColorStop(0, 'rgb(48 20 5 / .48)');
    g.addColorStop(.55, 'rgb(48 20 5 / .22)');
    g.addColorStop(1, 'rgb(48 20 5 / 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }));
  const soft = new MeshBasicMaterial({ map:shade, transparent:true, depthWrite:false });
  const plane = new PlaneGeometry();
  function shadow(group: Group, x: number, z: number, w: number, d: number) {
    const mesh = new Mesh(plane, soft);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, .009, z);
    mesh.scale.set(w, d, 1);
    group.add(mesh);
    return mesh;
  }

  // Keep one image per physical slot. Replacing a card invalidates the old
  // camera texture immediately, even during a pending load or a new deal.
  const shape = corners();
  const paper = new Color(C.c_fffaf0);
  function face(group: Group, width: number, ratio = 88 / 63) {
    const material = new MeshBasicMaterial({ color: paper });
    const mesh = new Mesh(shape, material);
    mesh.scale.set(width, width * ratio, 1);
    group.add(mesh);
    let previous = '';
    function show(src: string) {
      if (src === previous) return;
      previous = src;
      mesh.visible = false;
      if (material.map) {
        material.map.dispose();
        resources.delete(material.map);
        material.map = null;
      }
      if (!src) return;
      const image = new Image();
      image.onload = () => {
        if (!alive || previous !== src) return;
        const texture = keep(new Texture(image));
        texture.colorSpace = SRGBColorSpace;
        texture.anisotropy = 4;
        texture.needsUpdate = true;
        material.map = texture;
        material.needsUpdate = true;
        mesh.visible = true;
        refresh();
      };
      image.src = src;
    }
    mesh.visible = false;
    return { mesh, show };
  }
  let alive = true;
  const coin = new CylinderGeometry(.093, .093, .026, 28);
  const brass = new MeshLambertMaterial({ color:C.c_b8833a });
  // A physical row of the same pieces visible on the wholesale trays, then
  // the customer's public offers. Hidden rack contents are never requested.
  const counters = Array.from({length:20}, () => {
    const tile = face(details, .215, 1);
    tile.mesh.material.transparent = true;
    tile.mesh.material.alphaTest = .25;
    tile.mesh.rotation.x = -1.15;
    const contact = shadow(details, 0, 0, .385, .29);
    return {...tile, contact};
  });
  const wallet = Array.from({length:4}, () => {
    const stack = new Mesh(coin, brass);
    details.add(stack);
    const cap = face(details, .187, 1);
    cap.mesh.rotation.x = -Math.PI / 2;
    cap.mesh.material.transparent = true;
    cap.mesh.material.alphaTest = .3;
    const contact = shadow(details, 0, 0, .37, .36);
    return { ...cap, stack, contact };
  });

  const stand = new BoxGeometry(.91, .29, .084);
  const teal = new MeshLambertMaterial({color:C.c_1f5753});
  function book(x:number, z:number, yaw:number) {
    shadow(details, x, z, 1.73, .62);
    for (const s of [-1,1]) shadow(root, x - .27*Math.sin(yaw) + .33*s, z - .27*Math.cos(yaw), .66, .44);
    const pivot = new Group();
    pivot.position.set(x, .144, z);
    pivot.rotation.order = 'YXZ';
    pivot.rotation.y = yaw;
    details.add(pivot);
    pivot.add(new Mesh(stand, teal));
    const leaves = Array.from({length:4}, (_,i) => {
      const leaf = face(pivot, .209, 1.18);
      leaf.mesh.position.set((i - 1.5) * .22, 0, .044);
      return leaf;
    });
    return (images: HTMLImageElement[], flip: number) => {
      pivot.rotation.x = -.19 - .75 * flip;
      leaves.forEach((item, i) => item.show(images[i]?.getAttribute('src') ?? ''));
    };
  }
  const row = Array.from({length:8}, () => {
    const item = face(details, .38);
    const contact = shadow(details, 0, 0, .66, .88);
    return { ...item, contact };
  });
  const fore = new Group();
  const fan = Array.from({length:4}, () => face(fore, .264));
  function sync(stage: HTMLElement) {
    const cards = Array.from(stage.querySelectorAll<HTMLImageElement>('.pc-row .pc-main > img'));
    const held = Array.from(stage.querySelectorAll<HTMLImageElement>('.pc-portrait > img, .pc-hand .pc-mini > img'));
    const tokens = Array.from(stage.querySelectorAll<HTMLElement>('[data-zone="tray"],[data-zone="offer"]'));
    const coins = Array.from(stage.querySelectorAll<HTMLImageElement>('.pc-wallet img'));
    wallet.forEach(({mesh,stack,contact,show},i) => {
      const x = 1.19 + .196 * (i%2), z = -.63 + Math.floor(i/2) * .2;
      const n = Number(coins[i]?.nextElementSibling?.textContent?.slice(1)) || 1;
      stack.visible = contact.visible = !!coins[i];
      stack.position.set(x, .013 * n, z);
      stack.scale.y = n;
      mesh.position.set(x, n * .026 + .002, z);
      contact.position.set(x,.01,z);
      show(coins[i]?.getAttribute('src') ?? '');
    });
    counters.forEach(({mesh,contact,show}, i) => {
      const token = tokens[i];
      const f = fruits.find(id => id === token?.dataset.piece);
      show(f ? pieceImage(f, Number(token.dataset.value)) : '');
      const cols = Math.min(10, tokens.length);
      const x = ((i % Math.max(1,cols)) - (cols-1) / 2) * .229;
      mesh.position.set(x, .063, -1.035 + Math.floor(i / 10) * .191);
      contact.position.set(x, .01, mesh.position.z);
      contact.visible = !!f;
    });
    const scale = Math.min(1.18, 5 / Math.max(1, cards.length));
    row.forEach(({mesh, contact, show}, i) => {
      const dx = i - (cards.length - 1) / 2;
      show(cards[i]?.getAttribute('src') ?? '');
      mesh.scale.set(.39 * scale, .545 * scale, 1);
      mesh.position.set(dx * .44 * scale, .025, -.235 + dx * dx * .012);
      mesh.rotation.set(-Math.PI/2, 0, -dx * .057);
      contact.visible = !!cards[i];
      contact.position.set(mesh.position.x + .018, .01, mesh.position.z + .035);
    });
    const count = Math.min(held.length, fan.length);
    fan.forEach(({mesh, show},i) => {
      show(held[i]?.getAttribute('src') ?? '');
      mesh.position.set((i - (count - 1) / 2) * .081, -.01 * i, .012 * i);
      mesh.rotation.z = .13 - i * .175;
    });
  }
  function dispose() {
    alive = false;
    for (const map of resources) map.dispose();
    for (const geometry of [stand, shape, plane, coin]) geometry.dispose();
    teal.dispose();
  }
  return { root, details, fore, book, sync, dispose };
}
