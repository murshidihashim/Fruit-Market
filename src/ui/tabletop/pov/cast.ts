// Shopkeepers S01–S08. Each rigid part of the puppet is a single vertex-painted
// mesh. The caller supplies only public actions, never a price or concealed card.
import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Group,
  Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C } from '../../palette';

type Point = [number, number, number];
type Side = -1 | 1;
const sides = [-1, 1] as const;
const { sin, cos, PI } = Math;
const ink = C.c_2b2420, hair = C.xInk, gold = C.c_ffc739, linen = C.c_fff3dc;
const outfits = [
  { skin: C.c_d9895f, shirt: C.xAppleDark, trim: linen },        // Rosa
  { skin: C.xSkin, shirt: C.c_00675c, trim: linen },              // Uncle Benny
  { skin: C.c_f0b48c, shirt: C.c_9c2b32, trim: gold },           // Ah Chen
  { skin: C.c_e39a63, shirt: linen, trim: C.xBerryDark },        // Saleh
  { skin: C.c_a8683f, shirt: linen, trim: C.c_6e4129 },         // Raj
  { skin: C.c_c4723a, shirt: C.xCapTop, trim: C.xAppleDark },   // Kiki
  { skin: C.xSkin, shirt: C.c_3f6b2a, trim: C.c_9cc45a },       // Pak Din
  { skin: C.c_d9895f, shirt: C.xBerryDark, trim: C.c_7a4a2e },  // Farah
];
const clothes = (id: number) => outfits[id - 1] ?? outfits[0];

// Flatten only the parts sharing one joint. This keeps the animated cast at
// roughly 17 draws per seat without a skeleton, textures or per-frame uploads.
class Clay {
  private pieces: BufferGeometry[] = [];

  private paint(g: BufferGeometry, tone: string) {
    const tint = new Color(tone);
    const pos = g.getAttribute('position');
    const colors = new Float32Array(3 * pos.count);
    for (let i = 0; i < pos.count; i++) {
      // A little mottling and warm fill on the underside of the modelling clay.
      const grain = sin(61 * pos.getX(i) - 23 * pos.getY(i)) * sin(48 * pos.getZ(i) + 15 * pos.getX(i));
      const soft = .96 + .04 * grain + .055 * g.getAttribute('normal').getY(i);
      colors[3 * i] = tint.r * soft;
      colors[3 * i + 1] = tint.g * soft;
      colors[3 * i + 2] = tint.b * soft;
    }
    g.setAttribute('color', new BufferAttribute(colors, 3));
    this.pieces.push(g);
  }
  oval(tone: string, center: Point, radii: Point, roll = 0, yaw = 0, pitch = 0, arc = PI) {
    const n = Math.max(...radii) > .28 ? 28 : Math.max(...radii) > .085 ? 16 : 12;
    const g = new SphereGeometry(1, n, n / 2 + 2, 0, PI * 2, 0, arc);
    this.paint(g.scale(...radii).rotateX(pitch).rotateY(yaw).rotateZ(roll).translate(...center), tone);
  }
  line(tone: string, radius: number, ...points: Point[]) {
    const curve = new CatmullRomCurve3(points.map(p => new Vector3(...p)), false, 'catmullrom');
    this.paint(new TubeGeometry(curve, points.length * 4, radius, 7), tone);
  }
  loop(tone: string, size: number, radius: number, center: Point, pitch = 0, yaw = 0, height = 1) {
    this.paint(new TorusGeometry(size, radius, 8, 32).scale(1, height, 1)
      .rotateX(pitch).rotateY(yaw).translate(...center), tone);
  }
  straw() {
    this.paint(new CylinderGeometry(.045, .623, .32, 40).translate(0, .414, 0), C.c_f3d9a4);
    this.loop(C.c_d9b56a, .616, .018, [0, .255, 0], PI / 2);
    for (let i = 0; i < 16; i++) {
      const a = i * PI / 8;
      this.line(C.c_d9b56a, .006, [.04 * sin(a), .574, .04 * cos(a)], [.615 * sin(a), .258, .615 * cos(a)]);
    }
  }
  mesh() {
    const geometry = mergeGeometries(this.pieces);
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, roughness: .83 }));
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

function headdress(c: Clay, id: number) {
  if (id === 8) {
    // Farah's brown hijab frames the face and falls over a blue collar.
    c.oval(C.c_6e4129, [0, .01, -.112], [.491, .516, .448]);
    c.loop(C.c_7a4a2e, .392, .087, [0, .005, .093], 0, 0, 1.085);
    c.loop(C.c_5e3622, .39, .044, [0, .004, .176], 0, 0, 1.065);
    c.oval(hair, [0, 0, .01], [.458, .463, .416], 0, 0, -.62, PI / 2);
    return;
  }
  const grey = C.c_c9b8a0;
  c.oval(id === 7 ? grey : hair, [0, .005, -.016], [.46, .461, .431], -.07, 0, -.47, PI / 2);
  if (id === 1 || id === 6) {
    // Long hair, fabric head band and button earrings.
    c.oval(hair, [0, -.181, -.236], [.49, .604, .243]);
    for (const side of sides) {
      c.oval(hair, [side * .316, -.322, -.185], [.195, .413, .166], side * .16);
      c.oval(id === 1 ? C.xApple : gold, [side * .414, -.144, .115], [.066, .068, .048]);
    }
    const band: Point[] = [];
    for (let i = -5; i <= 5; i++) {
      const a = i * PI / 10;
      band.push([.435 * sin(a), .375 * cos(a), .056 + .129 * cos(a)]);
    }
    c.line(id === 1 ? linen : C.c_9a6040, .054, ...band);
  }
  if (id === 1) {
    for (let i = 0; i < 7; i++) {
      const a = i * 2 * PI / 7;
      c.oval(i % 2 ? C.xApple : C.xAppleDark, [.302 - .079 * sin(a), .324 + .079 * cos(a), .225],
        [.056, .092, .045], a);
    }
    c.oval(linen, [.302, .324, .267], [.061, .061, .04]);
  } else if (id === 3) {
    c.oval(hair, [0, .445, -.068], [.157, .146, .165]);
    c.loop(C.c_9c2b32, .131, .023, [0, .409, -.068], PI / 2);
    c.line(hair, .022, [-.155, .469, 0], [.289, .465, 0]);
    c.oval(linen, [.29, .465, 0], [.075, .075, .055]);
    c.oval(C.xApple, [.29, .465, .04], [.046, .046, .033]);
  } else if (id === 7) {
    c.straw();
  } else if (id === 2 || id === 4 || id === 5) {
    const cap = id === 5 ? C.c_8a5a3b : hair;
    c.oval(cap, [0, .147, -.025], [.46, .349, .428], .064, 0, -.035, PI / 2);
    c.loop(id === 5 ? C.c_5b3a24 : linen, .423, .042, [0, .191, -.025], PI / 2, 0, .935);
    if (id === 2) c.oval(hair, [.388, .209, .04], [.304, .048, .214], -.125);
    if (id === 5) c.oval(cap, [0, .164, .232], [.463, .042, .226], .064);
  }
}

function face(id: number) {
  const c = new Clay(), skin = clothes(id).skin;
  c.oval(skin, [0, 0, 0], [.431, .417, .387]);
  for (const s of sides) {
    if (id !== 8) {
      c.oval(skin, [s * .42, -.037, .012], [.081, .098, .061]);
      c.oval(C.c_c65a3a, [s * .446, -.038, .059], [.035, .051, .017]);
    } else c.oval(gold, [s * .4, -.172, .181], [.055, .055, .038]);
    c.oval(id === 5 || id === 6 ? C.c_b14f32 : C.c_e8735d,
      [s * .267, -.091, .285], [.079, .056, .019], s * .13, s * .75, .21);
    if (id === 4 || id === 5) {
      c.loop(ink, .143, .018, [s * .163, .015, .41], 0, s * .128);
      c.line(ink, .014, [s * .301, .017, .39], [s * .392, .038, .266], [s * .444, .031, .014]);
    }
    if (id === 4 || id === 5 || id === 7) {
      const scale = id === 7 ? 1.28 : id === 5 ? .885 : 1;
      const tone = id === 7 ? C.c_c9b8a0 : hair;
      c.oval(tone, [s * .07, -.124, .388], [.093 * scale, .046 * scale, .053], -s * .38, s * .15);
      c.oval(tone, [s * .14 * scale, -.143, .363], [.06 * scale, .023, .035], s * .35, s * .4);
      if (id === 4) c.oval(tone, [s * .182, -.12, .348], [.045, .018, .023], s * .804, s * .3);
    }
  }
  if (id === 4 || id === 5) c.line(ink, .015, [-.038, .012, .43], [0, .03, .44], [.038, .012, .43]);
  if (id === 2) {
    c.oval(hair, [0, -.235, .018], [.424, .269, .379]);
    c.oval(C.xApple, [0, -.064, .431], [.106, .095, .103]);
    c.oval(C.xRedTint, [-.036, -.022, .516], [.019, .013, .012]);
  } else {
    c.oval(skin, [0, -.059, .383], [.061, .053, .061]);
  }
  headdress(c, id);
  return c.mesh();
}

function expression(head: Group, id: number) {
  const glasses = id === 4 || id === 5;
  const eyes = sides.map(s => {
    const socket = new Group();
    socket.position.set(.159 * s, .021, .345);
    socket.rotation.y = s * .29;
    const eye = new Clay(), pupil = new Clay(), brow = new Clay(), lid = new Clay();
    eye.oval(C.c_fffaf0, [0, 0, 0], [.095, .084, .052]);
    if (id === 1 || id === 6 || id === 8) {
      eye.line(ink, .012, [-.07 * s, .055, .014], [.021 * s, .09, .013], [.112 * s, .069, .013]);
    }
    pupil.oval(ink, [0, 0, 0], [.05, .057, .023]);
    pupil.oval(C.c_fffaf0, [-.013, .022, .019], [.012, .014, .009]);
    const iris = pupil.mesh();
    iris.position.z = .047;
    brow.line(id === 7 ? C.c_c9b8a0 : ink, id === 2 || id === 7 ? .023 : .017,
      [-.073, -.013, 0], [-.034, .007, 0], [0, .011, 0], [.034, .007, 0], [.073, -.013, 0]);
    const arch = brow.mesh();
    arch.rotation.y = s * .37;
    lid.line(ink, .014, [-.079, -.009, .021], [0, .025, .039], [.079, -.009, .021]);
    const closed = lid.mesh();
    closed.position.copy(socket.position);
    closed.rotation.copy(socket.rotation);
    socket.add(eye.mesh(), iris);
    head.add(socket, arch, closed);
    return { socket, iris, arch, closed, s };
  });
  const smile = new Clay();
  if (id === 8) {
    smile.oval(C.c_4a2b30, [0, 0, 0], [.076, .053, .019]);
    smile.oval(C.c_e8735d, [0, -.022, .013], [.043, .017, .009]);
  } else {
    smile.line(C.c_4a2b30, .027, [-.107, .035, -.023], [-.065, -.005, -.006],
      [0, -.024, 0], [.065, -.005, -.006], [.107, .035, -.023]);
    smile.oval(C.c_4a2b30, [0, -.012, .001], [.082, .041, .015]);
    smile.line(linen, .015, [-.083, .026, .002], [-.047, .01, .018], [0, .007, .022],
      [.047, .01, .018], [.083, .026, .002]);
  }
  const mouth = smile.mesh();
  mouth.position.set(0, id === 7 ? -.224 : -.201, id === 2 ? .405 : id === 7 ? .337 : .35);
  mouth.rotation.x = .45;
  const frown = new Clay();
  frown.line(C.c_4a2b30, .016, [-.072, -.016, -.014], [0, .016, 0], [.072, -.016, -.014]);
  const pout = frown.mesh();
  pout.position.copy(mouth.position);
  pout.rotation.copy(mouth.rotation);
  head.add(mouth, pout);
  return (t: number, look: number, attention: number, joy: number) => {
    const blink = Math.min(1, Math.abs(((t + id * .78) % (3.52 + id * .12)) - 1.4) * 10);
    for (const { socket, iris, arch, closed, s } of eyes) {
      closed.visible = blink < .36 || joy > (id === 7 || id === 3 ? .35 : .71);
      socket.visible = !closed.visible;
      const openness = id === 2 ? .72 : id === 3 || id === 7 ? .825 : .97;
      socket.scale.y = .05 + .95 * blink * (openness + .09 * attention - .31 * Math.abs(joy));
      iris.position.x = look * .031 - s * .014;
      iris.position.y = -.002 - .011 * attention + .01 * joy;
      arch.position.set(.159 * s, (glasses ? .199 : id === 2 ? .105 : .15) + .012 * (attention + joy)
        + (id === 1 && s === 1 ? .03 : 0), glasses ? .308 : .351);
      arch.rotation.z = s * ((id === 2 ? .29 : id === 1 ? .18 : 0) - joy * .25);
    }
    mouth.visible = joy > -.37;
    pout.visible = !mouth.visible;
    mouth.scale.set((id === 8 ? .61 : 1) + .23 * joy, .93 + .67 * joy + .1 * attention, 1);
  };
}

function torso(id: number) {
  const c = new Clay();
  const { shirt, skin, trim } = clothes(id);
  c.oval(shirt, [0, .008, 0], [.436, .514, .306]);
  c.oval(skin, [0, .509, 0], [.168, .209, .148]);
  if (id === 1 || id === 2) {
    c.oval(linen, [0, -.014, .248], [.326, .319, .085]);
    for (const s of sides) {
      c.oval(linen, [s * .23, .307, .188], [.052, .213, .05], -s * .16, 0, -.5);
      c.oval(gold, [s * .222, .181, .301], [.023, .023, .015]);
    }
  } else if (id === 3) {
    c.loop(shirt, .186, .065, [0, .475, 0], PI / 2);
    for (let i = 0; i < 3; i++) {
      const y = .37 - i * .134;
      const z = .314 * Math.sqrt(1 - (y / .521) ** 2);
      c.oval(gold, [0, y, z], [.091, .014, .016]);
      for (const s of sides) c.oval(gold, [s * .089, y, z], [.023, .023, .02]);
    }
  } else if (id === 4 || id === 5) {
    if (id === 4) {
      c.oval(trim, [0, .379, .22], [.071, .07, .047]);
      c.oval(trim, [0, .168, .291], [.062, .228, .037], 0, 0, -.306);
    }
    for (const s of sides) {
      if (id === 5) c.oval(trim, [s * .292, .14, .127], [.127, .319, .11], -s * .09, 0, -.25);
      c.oval(linen, [s * .128, .394, .174], [.076, .149, .04], s * .69, 0, -.57);
    }
  } else if (id === 8) {
    c.oval(trim, [0, .504, -.006], [.398, .255, .277]);
    for (const s of sides) {
      c.oval(s === 1 ? trim : C.c_5e3622, [0, .42 + s * .056, .213], [.397, .115, .109], s * .293);
    }
  } else {
    c.loop(trim, .168, .038, [0, .481, 0], PI / 2);
    if (id === 7) {
      for (const s of sides) c.oval(trim, [s * .128, .384, .157], [.072, .164, .045], s * .579, 0, -.637);
    }
  }
  return c.mesh();
}

// The wrist is the origin. The camera's hands and the hands across the counter
// share a sculpt. Turning it by half a turn makes each thumb point inwards.
function palm(id: number, side: Side, firstPerson: boolean) {
  const c = new Clay();
  const { skin, shirt, trim } = clothes(id);
  c.oval(skin, [0, 0, -.099], [.123, .075, .149]);
  c.oval(skin, [-side * .115, -.013, -.143], [.054, .049, .104], 0, side * .42);
  for (let i = 0; i < 4; i++) {
    const x = side * (i - 1.5) * .052;
    const length = [.109, .121, .112, .09][i];
    c.oval(skin, [x, -.018, -.222], [.032, .048, length], 0, -x * .43, -.223);
  }
  if (firstPerson) {
    c.oval(shirt, [0, .001, .289], [.146, .131, .279]);
    c.loop(trim, .11, .021, [0, 0, .11]);
    c.oval(skin, [0, 0, .057], [.092, .081, .125]);
  }
  return c.mesh();
}

export function makeHand(id: number, side: Side) {
  const wrist = new Group();
  wrist.add(palm(id, side, true));
  return wrist;
}

const up = new Vector3(0, 1, 0);
function arm(parent: Group, id: number, side: Side) {
  const { shirt, trim, skin } = clothes(id);
  const sleeve = new Clay(), forearm = new Clay();
  sleeve.oval(shirt, [0, 0, 0], [.151, .757, .153]);
  sleeve.loop(trim, .129, .015, [0, .354, 0], PI / 2);
  forearm.oval(id === 3 || id === 4 || id === 5 || id === 8 ? shirt : skin, [0, 0, 0], [.116, .721, .115]);
  forearm.oval(skin, [0, .425, 0], [.092, .267, .085]);
  const upper = sleeve.mesh(), lower = forearm.mesh(), hand = palm(id, side, false);
  parent.add(upper, lower, hand);
  const shoulder = new Vector3(), elbow = new Vector3(), direction = new Vector3();
  function span(part: Mesh, a: Vector3, b: Vector3) {
    direction.subVectors(b, a);
    part.position.copy(a).lerp(b, .5);
    part.scale.y = direction.length();
    part.quaternion.setFromUnitVectors(up, direction.normalize());
  }
  return (breath: number, lean: number, reach: number, joy: number) => {
    const active = side === (id === 1 || id === 6 ? 1 : -1) ? reach : .13 * reach;
    const lift = .195 * sin(PI * active) + .071 * Math.abs(joy);
    shoulder.set(side * .354, .329 + breath, lean);
    elbow.set(side * (.515 - .178 * active), .124 + lift * .65, .218 + .293 * active);
    hand.position.set(side * (.382 - .235 * active), .103 + lift, .485 + .405 * active);
    hand.rotation.set(-lift * .47, PI - side * (.373 + .123 * active), side * .113);
    span(upper, shoulder, elbow);
    span(lower, elbow, hand.position);
  };
}

export function makeKeeper(id: number) {
  const root = new Group(), head = new Group(), body = torso(id);
  root.add(body, head);
  head.add(face(id));
  const emote = expression(head, id);
  const arms = sides.map(side => arm(root, id, side));
  if (id === 2) root.scale.x = 1.115;
  if (id === 4 || id === 7) head.scale.set(1.041, .935, 1);
  if (id === 5 || id === 8) head.scale.set(.96, 1.025, 1);
  if (id === 3 || id === 6) root.scale.x = .957;

  function pose(time: number, look: number, engage: number, reach: number, joy: number) {
    const cycle = time * (1.72 + id * .044) + id * 1.65;
    const breath = .013 * sin(cycle);
    const lean = .04 * engage + .11 * reach;
    body.position.set(0, breath, lean);
    head.position.set(.024 * sin(.523 * cycle) + .034 * look, .96 + breath + .049 * joy - .036 * reach, lean * 1.54);
    head.rotation.set(.073 + .093 * engage + .174 * reach - .15 * joy + .024 * sin(cycle + .62),
      .465 * look + .031 * sin(.63 * cycle), .044 * sin(.78 * cycle) - .09 * look + (id % 2 ? .106 : -.101) * joy, 'YXZ');
    emote(time, look, engage, joy);
    for (const move of arms) move(breath, lean, reach, joy);
  }
  pose(0, 0, 0, 0, 0);
  return { root, pose };
}

// The left hand pinches the lower edge of the card fan. Fingertips sit behind
// the paper, with a separate curved thumb in front of it.
export function makeGrip(id: number) {
  const c = new Clay(), { skin, shirt, trim } = clothes(id);
  c.oval(shirt, [-.24, -.27, .082], [.139, .258, .13], -.74);
  c.oval(skin, [-.134, -.147, .005], [.097, .128, .077], -.79);
  c.loop(trim, .105, .017, [-.174, -.19, .04], 1.05, -.89);
  for (let i = 0; i < 4; i++) {
    c.oval(skin, [-.066, -.052 - i * .037, -.057], [.105, .027, .029], .37 - .08 * i);
  }
  c.oval(skin, [-.095, -.101, .049], [.078, .037, .036], .62);
  return c.mesh();
}
