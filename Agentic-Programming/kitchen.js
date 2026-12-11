"use strict";

const KITCHEN_OBJECTS = [
  "customer", "noodle", "broth", "pork", "onion", "noodleTray", "sesame", "bowl",
  "chef", "entrance", "table1", "table2", "table3",
];

const PREP_STATION_X = {
  noodle: -4.23,
  noodleTray: -2.82,
  broth: -1.41,
  bowl: 0,
  pork: 1.41,
  onion: 2.82,
  sesame: 4.23,
};
const PREP_STATION_Z = 1.62;
const ROOM = { left: -6.75, right: 6.75, back: -9, front: 4.65 };
const PREP_COUNTER = { x: 0, z: 2.12, width: 10.24, depth: 3.14 };
const SERVICE_COUNTER = { x: .45, z: -3.72, width: 7.12, depth: 1.19 };
const ENTRANCE = { x: .06, z: ROOM.back + .07, halfWidth: .89, outsideZ: ROOM.back - .94, lobbyZ: -7.94 };
const DINING_TABLES = [
  { id: "table1", x: -3.55, z: -7.23, width: 1.45, depth: 1.12, seat: 0xdc6854, guestSide: 1 },
  { id: "table2", x: 2.72, z: -7.17, width: 1.45, depth: 1.12, seat: 0x4e9d90, guestSide: -1 },
  { id: "table3", x: -4.50, z: -4.88, width: 1.24, depth: 1.04, seat: 0x4e9d90, guestSide: 1 },
];
const guestSeatX = (table) => table.x + table.guestSide * (table.width / 2 + .42);
const FLOOR_OBSTACLES = [
  PREP_COUNTER,
  SERVICE_COUNTER,
  ...DINING_TABLES.map((table) => ({ ...table, width: table.width + 1.56 })),
];
const KITCHEN_ANCHORS = {
  entrance: [ENTRANCE.x, 2.96, ENTRANCE.z + .23],
  ...Object.fromEntries(DINING_TABLES.map((table) => [table.id, [table.x, 1.30, table.z + .69]])),
  ...Object.fromEntries(Object.entries(PREP_STATION_X).map(([station, x]) =>
    [station, [x, 1.21, PREP_STATION_Z + .82]]
  )),
  noodleSteam: [PREP_STATION_X.noodle, 2.12, PREP_STATION_Z],
  porkSteam: [PREP_STATION_X.pork + .18, 1.73, PREP_STATION_Z],
  noodleClock: [PREP_STATION_X.noodle, 2.52, PREP_STATION_Z],
  porkClock: [PREP_STATION_X.pork, 2.18, PREP_STATION_Z],
};

const LANDING_INGREDIENTS = ["broth", "noodles", "pork", "onion", "sesame"];
const LANDING_MS = 340;
const BOWL_SCALE = .52;
const VERTEX_SIZE = 9;
const CHEF_HEIGHT_SCALE = 1.28;
const CHEF_REST = { hip: .72, knee: .41, ankle: .10, shoulder: 1.12, elbow: .94 };
const CHEF_PARTS = { thigh: 0, shin: 1, shoe: 2, upperArm: 3, forearm: 4 };
const CHEF_PARTS_PER_SIDE = Object.keys(CHEF_PARTS).length;
const CHEF_LIMB_COUNT = CHEF_PARTS_PER_SIDE * 2;
const CHEF_STRIDE = 1.35;
const CHEF_SETTLE_MS = 140;

const subtract = (a, b) => a.map((value, index) => value - b[index]);
const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
const cross = ([ax, ay, az], [bx, by, bz]) => [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
const unit = (vector) => {
  const length = Math.hypot(...vector);
  return length === 0 ? vector : vector.map((value) => value / length);
};

const CAMERA_NEAR = .055;
const CAMERA_FAR = 46;
const CAMERA_FOV = Math.PI * 62 / 180;
const CAMERA_FOLLOW_DISTANCE = 5.2;
const CAMERA_SHOULDER = 1.55;
const CEILING_HEIGHT = 3.76;
const keyLight = unit([-0.72, 1, 0.69]);
const lanternPositions = [[-3.55, 3.38, -7.38], [2.72, 3.38, -7.38]];

class KitchenMesh {
  constructor() {
    this.vertices = [];
    this.ingredient = 0;
  }

  surface(points, paint, object = "", opacity = 1) {
    const normal = unit(cross(subtract(points[1], points[0]), subtract(points[2], points[0])));
    const center = [0, 1, 2].map((axis) =>
      points.reduce((sum, point) => sum + point[axis], 0) / points.length
    );
    const diffuse = Math.max(0, dot(normal, keyLight));
    let lanternLight = 0;
    for (const lantern of lanternPositions) {
      const offset = subtract(lantern, center);
      const facing = Math.max(0, dot(normal, unit(offset)));
      lanternLight += .27 * facing / (2.6 + dot(offset, offset));
    }
    const lighting = [
      .76 + .23 * diffuse + lanternLight,
      .79 + .20 * diffuse + .92 * lanternLight,
      .81 + .17 * diffuse + .79 * lanternLight,
    ];
    const color = [16, 8, 0].map((shift, channel) =>
      Math.min(1, ((paint >> shift) & 255) * lighting[channel] / 255)
    );
    const id = KITCHEN_OBJECTS.indexOf(object) + 1;

    for (let index = 1; index < points.length - 1; index++) {
      for (const point of [points[0], points[index], points[index + 1]]) {
        this.vertices.push(...point, ...color, id, opacity, this.ingredient);
      }
    }
  }

  shadow(x, y, z, width, depth, strength = .22) {
    const rings = [[0, strength], [.48, strength * .82], [.75, strength * .34], [1, 0]];
    const sides = 32;
    const vertex = ([radius, opacity], side) => {
      const angle = side * Math.PI * 2 / sides;
      return [x + Math.cos(angle) * width * radius, y, z + Math.sin(angle) * depth * radius,
        .20, .32, .30, 0, opacity, 0];
    };
    for (let index = 1; index < rings.length; index++) {
      for (let side = 0; side < sides; side++) {
        const inner = rings[index - 1], outer = rings[index];
        const a = vertex(inner, side), b = vertex(inner, side + 1);
        const c = vertex(outer, side), d = vertex(outer, side + 1);
        this.vertices.push(...a, ...c, ...d, ...a, ...d, ...b);
      }
    }
  }

  box(x, y, z, width, height, depth, color, object, opacity) {
    const left = x - width / 2;
    const right = x + width / 2;
    const top = y + height / 2;
    const bottom = y - height / 2;
    const back = z - depth / 2;
    const front = z + depth / 2;
    const a = [left, bottom, back], b = [right, bottom, back];
    const c = [left, top, back], d = [right, top, back];
    const e = [left, bottom, front], f = [right, bottom, front];
    const g = [left, top, front], h = [right, top, front];
    for (const face of [[c, g, h, d], [e, f, h, g], [a, c, d, b],
                        [b, d, h, f], [a, e, g, c], [a, b, f, e]]) {
      this.surface(face, color, object, opacity);
    }
  }

  lathe(x, z, profile, color, object, sides = 24, zScale = 1) {
    const rings = profile.map(([radius, y]) => Array.from({ length: sides }, (_, index) => {
      const angle = 2 * Math.PI * index / sides;
      return [x + radius * Math.cos(angle), y, z + radius * zScale * Math.sin(angle)];
    }));

    for (let ring = 0; ring < rings.length - 1; ring++) {
      for (let side = 0; side < sides; side++) {
        const next = (side + 1) % sides;
        const lower = rings[ring], upper = rings[ring + 1];
        if (profile[ring][0] === 0) {
          this.surface([lower[side], upper[side], upper[next]], color, object);
        } else if (profile[ring + 1][0] === 0) {
          this.surface([lower[side], upper[side], lower[next]], color, object);
        } else {
          this.surface([lower[side], upper[side], upper[next], lower[next]], color, object);
        }
      }
    }
  }

  cylinder(x, y, z, radius, height, color, object, sides = 24, zScale = 1) {
    const bottom = y - height / 2, top = y + height / 2;
    this.lathe(x, z, [[0, bottom], [radius, bottom], [radius, top], [0, top]], color, object, sides, zScale);
  }

  ellipsoid(x, y, z, width, height, depth, color, object) {
    const profile = Array.from({ length: 9 }, (_, index) => {
      const angle = Math.PI * index / 8;
      const radius = index === 0 || index === 8 ? 0 : Math.sin(angle) * width;
      return [radius, y - Math.cos(angle) * height];
    });
    this.lathe(x, z, profile, color, object, 16, depth / width);
  }

  rod(start, end, radius, color, object) {
    const axis = unit(subtract(end, start));
    const seed = Math.abs(axis[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
    const right = unit(cross(seed, axis));
    const up = cross(axis, right);
    const ring = (center, side) => {
      const angle = 2 * Math.PI * side / 6;
      return center.map((value, i) => value + radius * (right[i] * Math.cos(angle) + up[i] * Math.sin(angle)));
    };

    for (let side = 0; side < 6; side++) {
      const next = (side + 1) % 6;
      this.surface([ring(start, side), ring(start, next), ring(end, next), ring(end, side)], color, object);
    }
  }

  tube(points, radius, color, object) {
    const sides = 8;
    const rings = points.map((center, index) => {
      const before = points[Math.max(0, index - 1)];
      const after = points[Math.min(points.length - 1, index + 1)];
      const tangent = unit(subtract(after, before));
      const seed = Math.abs(tangent[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
      const right = unit(cross(seed, tangent));
      const up = cross(tangent, right);
      return Array.from({ length: sides }, (_, side) => {
        const angle = side * Math.PI * 2 / sides;
        return center.map((value, axis) => value
          + radius * (right[axis] * Math.cos(angle) + up[axis] * Math.sin(angle)));
      });
    });

    for (let index = 1; index < rings.length; index++) {
      const start = rings[index - 1], end = rings[index];
      for (let side = 0; side < sides; side++) {
        const next = (side + 1) % sides;
        this.surface([start[side], start[next], end[next], end[side]], color, object);
      }
    }
  }
}

function addWoodTop(mesh, x, y, z, width, depth, object) {
  const boards = [0xf3d9a8, 0xeccb99, 0xefd3a1, 0xf8e0b3, 0xedce9f];
  const spacing = depth / boards.length;
  for (const [index, color] of boards.entries()) {
    const boardZ = z + (index - 2) * spacing;
    mesh.box(x, y, boardZ, width, .026, spacing - .012, color, object);
    for (let grain = 0; grain < 3; grain++) {
      const offset = (grain - 1) * .24 + Math.cos(index * 1.7 + grain) * .06;
      const length = width * (.16 + .065 * ((index + grain) % 3));
      mesh.box(x + offset * width, y + .014, boardZ + (grain - 1) * spacing * .23,
        length, .003, .014, grain === 1 ? 0xdfbc87 : 0xd5af7d, object);
    }
  }
}

function buildBacksplash(mesh, z) {
  const spacing = .62;
  const columns = 21;
  const span = spacing * columns;
  const paints = [0xfff3db, 0xe9e5d3, 0xf9eed9, 0xfff8e6];

  for (let row = 0; row < 3; row++) {
    const stagger = row % 2 / 2;
    for (let column = 0; column < columns + Math.ceil(stagger); column++) {
      const left = Math.max(0, (column - stagger) * spacing);
      const right = Math.min(span, (column + 1 - stagger) * spacing);
      if (left - span / 2 < ENTRANCE.x + ENTRANCE.halfWidth
        && right - span / 2 > ENTRANCE.x - ENTRANCE.halfWidth) continue;
      const x = (left + right - span) / 2;
      const y = 1 + row * .25;
      mesh.box(x, y, z + .032, right - left - .024, .226, .043, paints[(column * 7 + row * 5) % paints.length]);
    }
  }
}

function buildDiningTable(mesh, { id, x, z, width, depth, seat }) {
  mesh.shadow(x, .024, z, width / 2 + .82, depth * .78, .25);
  mesh.box(x, 1.03, z, width, .15, depth, 0xdcaa79, id);
  addWoodTop(mesh, x, 1.116, z, width, depth, id);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      mesh.box(x + side * (width / 2 - .15), .52, z + end * (depth / 2 - .13), .105, 1, .115, 0x635047, id);
    }
    const chairX = x + side * (width / 2 + .42);
    mesh.box(chairX, .49, z, .58, .13, .59, seat, id);
    mesh.box(chairX + side * .247, .86, z, .10, .63, .58, seat, id);
    for (const legX of [-.21, .21]) {
      for (const legZ of [-.21, .21]) {
        mesh.box(chairX + legX, .25, z + legZ, .085, .46, .085, 0x5e5049, id);
      }
    }

    const placeX = x + side * (width * .24);
    mesh.cylinder(placeX, 1.15, z, .164, .039, 0xffe9c2, id, 16, .90);
    mesh.cylinder(placeX, 1.174, z, .123, .018, 0xfff6df, id, 16, .90);
    mesh.box(placeX + side * .174, 1.144, z, .021, .024, .24, 0xc2674e, id);
  }
  mesh.cylinder(x, 1.22, z - .34, .077, .18, 0x4f9a8d, id, 12);
  mesh.rod([x, 1.29, z - .34], [x + .06, 1.51, z - .33], .016, 0x5e824d, id);
  mesh.ellipsoid(x + .07, 1.48, z - .33, .071, .034, .035, 0xa0b66d, id);
}

function buildEntrance(mesh) {
  const { x, z, halfWidth } = ENTRANCE;
  const wood = 0x6e5142;
  const id = "entrance";
  mesh.box(x, 2.90, z, 1.95, .112, .22, wood, id);
  mesh.box(x, .032, z, 1.78, .025, .40, 0xd9c39c, id);
  for (const [index, side] of [-1, 1].entries()) {
    mesh.box(x + side * (halfWidth + .045), 1.45, z, .104, 2.92, .17, wood, id);
    mesh.ingredient = index + 1;
    const middle = x + side * halfWidth / 2;
    mesh.box(middle, 1.46, z, halfWidth - .07, 2.70, .026, 0x9fd7d7, id, .25);
    for (const dx of [-.40, .40]) mesh.box(middle + dx, 1.46, z, .057, 2.74, .066, wood, id);
    for (const y of [.12, .93, 1.83, 2.80]) mesh.box(middle, y, z, halfWidth - .045, .056, .071, wood, id);
    mesh.box(x + side * .15, 1.35, z + .060, .034, .25, .041, 0xf0ca88, id);
  }
  mesh.ingredient = 0;

  const canopy = 0xaa5041;
  mesh.box(x, 3.22, z - .43, 2.38, .105, 1.06, canopy);
  for (const dx of [-1.11, 1.11]) mesh.box(x + dx, 3.16, z - .78, .10, .27, .10, 0x79554a);
  mesh.box(x, 3.11, z - .94, 2.38, .13, .065, 0xc56451);
}

function buildDiningWall(mesh) {
  const z = ROOM.back;
  const wood = 0x806357;
  const brick = [0xd4a58b, 0xc4947f, 0xe1b197];
  const sections = [[ROOM.left, ENTRANCE.x - ENTRANCE.halfWidth], [ENTRANCE.x + ENTRANCE.halfWidth, ROOM.right]];
  for (const [left, right] of sections) {
    const x = (left + right) / 2, width = right - left;
    mesh.box(x, .48, z - .085, width, .96, .17, 0xa77564);
    mesh.box(x, 3.45, z - .085, width, .66, .17, 0xf2e4d0);
    for (let row = 0; row < 4; row++) {
      for (let n = 0; n < Math.ceil(width / .67); n++) {
        const slot = left + .34 + n * .67;
        const end = Math.min(right - .03, slot + .31);
        const start = Math.max(left + .03, slot - .31);
        if (end > start) mesh.box((start + end) / 2, .13 + row * .225, z + .011,
          end - start, .20, .034, brick[(n + row) % brick.length]);
      }
    }
  }
  mesh.box(0, 3.76, z + .008, ROOM.right - ROOM.left, .13, .27, wood);
  buildBacksplash(mesh, z + .035);

  for (const x of [-4.1, -2.11, 2.15, 4.18]) {
    mesh.box(x, 2.20, z + .071, 1.99, 1.94, .048, 0xc4e6df, "", .34);
    for (const side of [-1, 1]) mesh.box(x + side * 1.00, 2.2, z + .11, .095, 2.02, .14, wood);
    for (const y of [1.24, 2.12, 3.17]) mesh.box(x, y, z + .105, 2.06, .067, .13, wood);
    mesh.box(x, 2.20, z + .118, .045, 1.96, .11, 0x997a64);
    mesh.box(x, 1.19, z + .15, 2.06, .082, .23, 0xe8c897);
  }
  for (const x of [ROOM.left + .06, -5.25, -1.02, 1.14, 5.32, ROOM.right - .06]) {
    mesh.box(x, 2.14, z + .05, .145, 2.15, .13, wood);
  }
  for (const [x, width] of [[-5.91, 1.66], [-.99, .33], [1.07, .25], [5.96, 1.55]]) {
    mesh.box(x, 2.09, z - .04, width, 2.26, .17, 0xe4c3ab);
  }
  buildEntrance(mesh);
}

function buildEntryGarden(mesh) {
  const back = ROOM.back;
  mesh.box(0, -.22, back - 1.61, 13.42, .36, 3.18, 0x8aab76);
  mesh.box(ENTRANCE.x, -.026, back - 1.57, 2.32, .066, 3.12, 0xcac3ab);
  for (const x of [-4.74, -2.64, 2.69, 4.80]) {
    mesh.box(x, .17, back - .58, 1.68, .37, .55, 0xba886a);
    mesh.box(x, .36, back - .58, 1.58, .039, .47, 0x756044);
    for (let n = -2; n <= 2; n++) {
      const height = n % 2 === 0 ? .43 : .34;
      mesh.ellipsoid(x + n * .276, .37 + height * .59, back - .59, .23, height, .23,
        n % 2 === 0 ? 0x7f9f62 : 0x628754);
    }
  }
  for (const x of [-1.53, 1.63]) {
    mesh.cylinder(x, .16, back - 1.75, .205, .33, 0xc77a5f, "", 16);
    mesh.ellipsoid(x, .49, back - 1.75, .22, .32, .22, 0x648d58);
  }
}

function buildInteriorShell(mesh) {
  const width = ROOM.right - ROOM.left;
  const depth = ROOM.front - ROOM.back;
  const center = (ROOM.back + ROOM.front) / 2;
  const right = ROOM.right;
  const walnut = 0x806357;
  const plaster = 0xf1e6d3;
  const teal = 0x629b8e;

  mesh.box(0, CEILING_HEIGHT + .08, center, width + .30, .16, depth + .30, 0xf6ecdc);
  for (const z of [-7, -3.6, -.20, 3.2]) {
    mesh.box(0, CEILING_HEIGHT - .027, z, width, .115, .17, walnut);
  }

  mesh.box(0, CEILING_HEIGHT / 2, ROOM.front + .09, width + .16, CEILING_HEIGHT, .18, plaster);
  mesh.box(0, .63, ROOM.front - .014, width, 1.26, .06, teal);
  mesh.box(0, 1.29, ROOM.front - .041, width, .08, .09, walnut);
  for (const x of [-4.18, 0, 4.18]) {
    mesh.box(x, 2.25, ROOM.front - .036, 1.62, 1.08, .075, walnut);
    mesh.box(x, 2.25, ROOM.front - .084, 1.44, .90, .038, 0xf9e6bc);
    for (const y of [2.03, 2.25, 2.47]) {
      mesh.box(x, y, ROOM.front - .108, 1.08, .039, .018, 0xb98260);
    }
  }

  mesh.box(ROOM.left - .08, CEILING_HEIGHT / 2, 1.12, .16, CEILING_HEIGHT, 7.06, plaster);
  mesh.box(ROOM.left + .018, .59, 1.13, .07, 1.18, 7.02, teal);
  mesh.box(ROOM.left - .04, 3.46, -5.68, .16, .61, 6.64, plaster);

  mesh.box(right + .08, .48, center, .16, .96, depth, 0xca9a81);
  mesh.box(right + .08, 3.52, center, .16, .48, depth, plaster);
  const windowDepth = depth / 6;
  for (let bay = 0; bay < 6; bay++) {
    const z = ROOM.back + (bay + .5) * windowDepth;
    mesh.box(right + .04, 2.11, z, .045, 2.30, windowDepth - .08, 0xbce3da, "", .38);
    for (const y of [.99, 2.07, 3.26]) mesh.box(right, y, z, .13, .068, windowDepth, walnut);
    mesh.box(right, 2.12, z + windowDepth / 2, .15, 2.33, .08, walnut);
  }
}

function buildRoom(mesh) {
  const box = mesh.box.bind(mesh);
  const cylinder = mesh.cylinder.bind(mesh);
  const width = ROOM.right - ROOM.left;
  const depth = ROOM.front - ROOM.back;
  const middle = (ROOM.back + ROOM.front) / 2;
  box(0, -.22, middle, width, .44, depth, 0x8bb9ac);
  const tileSize = .9;
  for (let row = 0; row < Math.ceil(depth / tileSize); row++) {
    const tileDepth = Math.min(tileSize, depth - row * tileSize);
    const z = ROOM.back + row * tileSize + tileDepth / 2;
    for (let column = 0; column < width / tileSize; column++) {
      const paint = (row + column) % 2 === 0 ? 0xfcf1dd : 0xcce6da;
      box(ROOM.left + (column + .5) * tileSize, .008, z, tileSize - .023, .024, tileDepth - .023, paint);
    }
  }

  buildEntryGarden(mesh);
  buildDiningWall(mesh);
  buildInteriorShell(mesh);
  box(ROOM.left - .08, .47, -5.68, .16, .94, 6.64, 0xca9a81);
  box(ROOM.left - .02, 3.17, -5.68, .22, .16, 6.65, 0x806357);
  for (const z of [-7.94, -5.73, -3.51]) {
    box(ROOM.left - .02, 2.01, z, .045, 2.06, 2.15, 0xc4e6df, "", .35);
    box(ROOM.left + .026, 1.01, z, .15, .075, 2.17, 0xe2c097);
    box(ROOM.left + .023, 2.03, z, .11, .065, 2.21, 0x806357);
    box(ROOM.left + .021, 2.03, z + 1.09, .13, 2.24, .088, 0x806357);
  }

  for (const table of DINING_TABLES) buildDiningTable(mesh, table);
  for (const [x, y, z] of lanternPositions) {
    box(x, y + .34, (z + ROOM.back) / 2, .105, .12, z - ROOM.back, 0x548879);
    cylinder(x, y + .225, z, .032, .22, 0x347c72);
    mesh.ellipsoid(x, y, z, .26, .25, .26, 0xffe5ab);
    cylinder(x, y, z, .263, .022, 0xeaa663, "", 24);
  }

  mesh.shadow(.49, .025, SERVICE_COUNTER.z + .09, 4.04, 1.30, .26);
  mesh.shadow(.12, .027, PREP_COUNTER.z + .13, 5.65, 1.98, .28);

  // Customer counter and the kitchen island.
  const service = SERVICE_COUNTER;
  box(service.x, .54, service.z, service.width - .22, 1.01, service.depth - .20, 0x5ea89b);
  box(service.x, 1.10, service.z, service.width, .20, service.depth, 0xe9c495);
  addWoodTop(mesh, service.x, 1.198, service.z, service.width - .02, service.depth - .02);
  box(service.x, .76, service.z + .52, service.width - .44, .06, .06, 0xacd6bb);
  box(0, .55, 2.13, 9.97, 1.01, 2.88, 0x4c9f93);
  box(0, .16, 2.17, 10.14, .17, 2.90, 0x407f78);
  box(PREP_COUNTER.x, 1.09, PREP_COUNTER.z, PREP_COUNTER.width, .26, PREP_COUNTER.depth, 0xe8c392);
  addWoodTop(mesh, 0, 1.225, 2.12, 10.20, 3.10);
  box(0, 1.175, 3.694, 10.18, .023, .023, 0xfff0c8);
  for (let index = 0; index < 5; index++) {
    const x = (index - 2) * 1.92;
    box(x, .62, 3.58, 1.72, .49, .07, 0x79b7a7);
    box(x, .81, 3.63, .36, .053, .047, 0xf8dba9);
  }
  for (const x of [-4.92, 4.92]) box(x, .56, 3.60, .10, .74, .07, 0x4b9088);

}

function buildCustomer(mesh, state) {
  const id = "customer";
  const first = mesh.vertices.length;
  const x = 0, z = 0;
  const jacket = state.guestJacket, skin = 0xe4a87d, hair = 0x422b2b;
  for (const [index, side] of [-1, 1].entries()) {
    mesh.ingredient = state.guestSeated ? 0 : index + 3;
    mesh.rod([x + side * .37, 1.72, z], [x + side * .50, 1.23, z + .29], .13, jacket, id);
    mesh.ellipsoid(x + side * .51, 1.19, z + .31, .12, .13, .11, skin, id);
  }
  mesh.ingredient = 0;
  mesh.lathe(x, z, [[.26, .92], [.39, 1.13], [.44, 1.67], [.30, 1.86], [0, 1.89]], jacket, id, 16, .66);
  mesh.box(x, 1.48, z + .281, .085, .55, .04, 0xd6c79b, id);
  mesh.cylinder(x, 1.92, z, .15, .32, skin, id);
  mesh.ellipsoid(x, 2.29, z - .095, .405, .55, .335, hair, id);
  mesh.ellipsoid(x, 2.28, z + .093, .337, .411, .302, skin, id);
  mesh.ellipsoid(x - .12, 2.59, z + .065, .28, .195, .299, hair, id);
  mesh.ellipsoid(x + .186, 2.62, z + .05, .195, .14, .287, hair, id);
  for (const side of [-1, 1]) {
    mesh.ellipsoid(x + side * .123, 2.32, z + .371, .035, .043, .028, 0x392726, id);
    mesh.ellipsoid(x + side * .195, 2.23, z + .326, .047, .028, .024, 0xca7969, id);
  }
  mesh.ellipsoid(x, 2.17, z + .38, state.served ? .080 : .048, .027, .016, 0x914e43, id);
  const seated = state.guestSeated;
  if (seated) {
    for (let offset = first + 1; offset < mesh.vertices.length; offset += VERTEX_SIZE) mesh.vertices[offset] -= .37;
  }
  for (const [index, side] of [-1, 1].entries()) {
    const leg = side * .17;
    mesh.ingredient = seated ? 0 : index + 1;
    if (seated) {
      mesh.rod([leg, .60, -.03], [leg, .59, .36], .119, 0x473e3b, id);
      mesh.rod([leg, .59, .36], [leg, .17, .37], .109, 0x473e3b, id);
    } else {
      mesh.box(leg, .51, 0, .28, .90, .32, 0x473e3b, id);
    }
    mesh.box(leg, .13, seated ? .45 : .09, .30, .19, .39, 0x573634, id);
  }
  mesh.ingredient = 0;
}

function buildChef(mesh) {
  const id = "chef";
  const apron = 0xb34136, shirt = 0xfff1d5, skin = 0xc88a61;
  const firstVertex = mesh.vertices.length;
  for (const [index, side] of [-1, 1].entries()) {
    const part = index * CHEF_PARTS_PER_SIDE + 1;
    const { hip, knee, ankle, shoulder, elbow } = CHEF_REST;
    mesh.ingredient = part + CHEF_PARTS.thigh;
    mesh.box(side * .12, (hip + knee) / 2, 0, .17, hip - knee + .04, .22, 0x293f43, id);
    mesh.ingredient = part + CHEF_PARTS.shin;
    mesh.box(side * .12, (knee + ankle) / 2, 0, .15, knee - ankle + .04, .19, 0x293f43, id);
    mesh.ingredient = part + CHEF_PARTS.shoe;
    mesh.box(side * .12, .09, .058, .20, .14, .32, 0x273333, id);
    mesh.ingredient = part + CHEF_PARTS.upperArm;
    mesh.rod([side * .24, shoulder, 0], [side * .29, elbow - .02, 0], .082, shirt, id);
    mesh.ingredient = part + CHEF_PARTS.forearm;
    mesh.rod([side * .29, elbow + .025, 0], [side * .31, .82, .025], .067, shirt, id);
    mesh.ellipsoid(side * .31, .77, .034, .065, .080, .064, skin, id);
  }
  mesh.ingredient = 0;
  mesh.lathe(0, 0, [[.20, .57], [.25, 1.08], [.19, 1.21], [0, 1.24]], shirt, id, 16, .67);
  mesh.box(0, .81, .146, .36, .46, .066, apron, id);
  mesh.box(0, .82, 0, .41, .052, .34, apron, id);
  for (const side of [-1, 1]) {
    mesh.box(side * .117, 1.08, .155, .044, .21, .035, apron, id);
    mesh.ellipsoid(side * .083, 1.49, .21, .024, .032, .019, 0x312426, id);
  }
  mesh.ellipsoid(0, 1.46, -.025, .228, .257, .204, 0x46312e, id);
  mesh.ellipsoid(0, 1.43, .041, .208, .222, .188, skin, id);
  mesh.cylinder(0, 1.64, 0, .232, .115, 0xf9e7c5, id, 16, .84);
  mesh.cylinder(0, 1.655, 0, .235, .041, apron, id, 16, .84);
  mesh.ellipsoid(0, 1.78, 0, .26, .153, .224, shirt, id);
  // Keep the chef's face visible above the cookware.
  for (let y = firstVertex + 1; y < mesh.vertices.length; y += VERTEX_SIZE) {
    mesh.vertices[y] *= CHEF_HEIGHT_SCALE;
  }
}

function chefPose(travel, weight, transforms, holdingBowl = false) {
  const phase = (travel / CHEF_STRIDE) % 1;
  const bodyOffset = weight * (-.095 + .075 * Math.sin(phase * 2 * Math.PI) ** 2);
  const hip = CHEF_REST.hip * CHEF_HEIGHT_SCALE + bodyOffset;
  const shoulder = CHEF_REST.shoulder * CHEF_HEIGHT_SCALE + bodyOffset;
  const legLength = (CHEF_REST.hip - CHEF_REST.knee) * CHEF_HEIGHT_SCALE;
  const armLength = (CHEF_REST.shoulder - CHEF_REST.elbow) * CHEF_HEIGHT_SCALE;

  const place = (part, restHeight, y, z, angle) => {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const restY = restHeight * CHEF_HEIGHT_SCALE;
    transforms.set([y - restY * cos, z - restY * sin, cos, sin], part * 4);
  };

  for (let side = 0; side < 2; side++) {
    const part = side * CHEF_PARTS_PER_SIDE;
    const step = (phase + side * .5) % 1;
    const stance = .56;
    const swing = Math.max(0, (step - stance) / (1 - stance));
    const halfStep = CHEF_STRIDE * stance / 2;
    // The foot moves backward at ground speed during stance, then arcs forward.
    const ankleZ = weight * (step < stance
      ? halfStep - step * CHEF_STRIDE
      : -halfStep + 2 * halfStep * swing ** 2 * (3 - 2 * swing));
    const ankleY = CHEF_REST.ankle * CHEF_HEIGHT_SCALE + weight * .15 * Math.sin(Math.PI * swing);
    const drop = hip - ankleY;
    const reach = Math.hypot(drop, ankleZ);
    const halfReach = Math.min(reach / 2, legLength);
    const kneeBend = Math.sqrt(legLength ** 2 - halfReach ** 2);
    const kneeY = hip - (drop * halfReach - ankleZ * kneeBend) / reach;
    const kneeZ = (ankleZ * halfReach + drop * kneeBend) / reach;
    place(part + CHEF_PARTS.thigh, CHEF_REST.hip, hip, 0, Math.atan2(-kneeZ, hip - kneeY));
    place(part + CHEF_PARTS.shin, CHEF_REST.knee, kneeY, kneeZ, Math.atan2(kneeZ - ankleZ, kneeY - ankleY));
    place(part + CHEF_PARTS.shoe, CHEF_REST.ankle, ankleY, ankleZ, 0);

    const swingDirection = Math.cos(step * 2 * Math.PI);
    const armAngle = holdingBowl ? -.48 : weight * .45 * swingDirection;
    const elbowY = shoulder - armLength * Math.cos(armAngle);
    const elbowZ = -armLength * Math.sin(armAngle);
    const elbowAngle = holdingBowl ? -1.38 : armAngle - weight * (.13 + .15 * Math.max(0, -swingDirection));
    place(part + CHEF_PARTS.upperArm, CHEF_REST.shoulder, shoulder, 0, armAngle);
    place(part + CHEF_PARTS.forearm, CHEF_REST.elbow, elbowY, elbowZ, elbowAngle);
  }
  return bodyOffset;
}

function addNoodles(mesh, x, y, z, id, scale = 1, color = 0xffd16f) {
  for (let row = 0; row < 5; row++) {
    const shade = row % 2 === 0 ? color : color - 0x143900;
    for (let step = 0; step < 8; step++) {
      const vertex = (index) => [
        x + (index - 4) * .08 * scale,
        y + Math.cos(index * 1.6 + row) * .025 * scale,
        z + ((row - 2) * .094 + Math.sin(index * 1.7 + row) * .038) * scale,
      ];
      mesh.rod(vertex(step), vertex(step + 1), .036 * scale, shade, id);
    }
  }
}

function addPork(mesh, x, y, z, id, scale, cooked) {
  for (const side of [-1, 1]) {
    const sliceX = x + side * .18 * scale;
    const sliceZ = z + side * .17 * scale;
    mesh.cylinder(sliceX, y, sliceZ, .221 * scale, .076 * scale,
      cooked ? 0x8e492c : 0xb95e59, id, 20, .72);
    mesh.cylinder(sliceX, y + .041 * scale, sliceZ, .184 * scale, .014 * scale,
      cooked ? 0xf2c198 : 0xf0b5a4, id, 20, .68);
    mesh.cylinder(sliceX - .022 * scale, y + .05 * scale, sliceZ + .014 * scale, .135 * scale, .012 * scale,
      cooked ? 0xc57550 : 0xdc8579, id, 20, .62);
    if (cooked) {
      for (const offset of [-.043, .035]) {
        const lineZ = sliceZ + offset * scale;
        mesh.rod([sliceX - .095 * scale, y + .055 * scale, lineZ],
          [sliceX + .045 * scale, y + .055 * scale, lineZ + .044 * scale], .012 * scale, 0x82422c, id);
      }
    }
  }
}

function addOnion(mesh, x, y, z, id, chops, scale = 1) {
  if (chops < 3) {
    for (let row = 0; row < 3; row++) {
      const zOffset = (row - 1) * .105;
      mesh.rod([x - .36, y, z + zOffset], [x + .31 - chops * .12, y, z + zOffset + .13],
        .042, row === 1 ? 0x83ab58 : 0x539656, id);
    }
  }
  for (let index = 0; index < chops * 4; index++) {
    const angle = index * 2.4;
    const radius = Math.sqrt(index) * .084 * scale;
    const pieceX = x + (chops < 3 ? .29 : 0) + Math.cos(angle) * radius;
    const pieceZ = z + Math.sin(angle) * radius;
    const bottom = y - .024 * scale;
    const top = y + .037 * scale;
    mesh.lathe(pieceX, pieceZ, [[.028 * scale, bottom], [.060 * scale, bottom],
      [.063 * scale, top], [.030 * scale, top], [.028 * scale, bottom]],
      index % 2 ? 0x9bc858 : 0x478148, id, 10, .79);
  }
}

function buildStations(mesh, state) {
  const z = PREP_STATION_Z;
  const stove = (x, id, cooking = false) => {
    mesh.shadow(x + .06, 1.246, z + .1, .76, .69);
    mesh.box(x, 1.31, z, 1.29, .16, 1.09, 0x425c59, id);
    mesh.box(x, 1.40, z, 1.18, .065, .90, 0x7c9791, id);
    mesh.box(x, 1.36, z + .55, 1.14, .025, .035, 0xc2d2c5, id);
    mesh.box(x + .41, 1.311, z + .57, .16, .064, .055, 0x304f4b, id);
    mesh.box(x - .39, 1.315, z + .57, .082, .055, .035, cooking ? 0xff9853 : 0x8ba39b, id);
  };

  const noodle = PREP_STATION_X.noodle;
  stove(noodle, "noodle", state.noodleCooking);
  mesh.cylinder(noodle, 1.465, z, .59, .09, 0x395552, "noodle");
  mesh.cylinder(noodle, 1.506, z, .544, .018, state.noodleCooking ? 0xff9a52 : 0x65837c, "noodle");
  mesh.lathe(noodle, z, [[.45, 1.47], [.49, 1.55], [.52, 2.00], [.55, 2.02],
    [.55, 2.08], [.49, 2.08], [.46, 1.59], [0, 1.59]], 0x35a999, "noodle");
  mesh.lathe(noodle, z, [[.546, 2.046], [.553, 2.082], [.491, 2.084]], 0xc0ebd4, "noodle");
  mesh.cylinder(noodle, 1.924, z, .48, .036, 0x80c7b7, "noodle");
  for (const side of [-1, 1]) {
    mesh.box(noodle + side * .557, 1.93, z, .19, .09, .23, 0x345b56, "noodle");
  }
  if (state.noodleCooking) {
    addNoodles(mesh, noodle, 1.978, z, "noodle", .95);
    for (const [dx, dz, size] of [[-.29, .15, .062], [.14, -.22, .076], [.29, .10, .049]]) {
      mesh.ellipsoid(noodle + dx, 1.984 + size * .3, z + dz, size, size * .58, size, 0xb6d1b6, "noodle");
    }
  }

  const broth = PREP_STATION_X.broth;
  stove(broth, "broth");
  mesh.lathe(broth, z, [[.41, 1.44], [.52, 1.55], [.50, 1.89], [.54, 1.96],
    [.47, 1.985], [.43, 1.60], [0, 1.60]], 0xdb6655, "broth");
  mesh.cylinder(broth, 1.91, z, .455, .036, state.brothSelected ? 0xe8ad59 : 0xbd884f, "broth");
  mesh.rod([broth - .07, 1.96, z + .06], [broth + .385, 2.29, z - .30], .046, 0xe1c7a2, "broth");
  mesh.ellipsoid(broth - .09, 1.954, z + .07, .13, .062, .10, 0xe1c7a2, "broth");

  const pork = PREP_STATION_X.pork;
  stove(pork, "pork", state.pork === "cooking");
  mesh.box(pork, 1.49, z, 1.13, .16, .83, 0x3c5b55, "pork");
  for (let index = 0; index < 6; index++) {
    mesh.box(pork, 1.59, z - .33 + index * .123, 1.04, .047, .065,
      state.pork === "cooking" ? 0xba7158 : 0x89aaa0, "pork");
  }
  if (state.pork !== "plated") addPork(mesh, pork, 1.68, z, "pork", 1.02, state.pork === "ready");

  const onion = PREP_STATION_X.onion;
  mesh.shadow(onion + .06, 1.246, z + .07, .77, .65);
  mesh.box(onion, 1.31, z, 1.26, .145, 1.03, 0xb9845e, "onion");
  mesh.box(onion, 1.391, z, 1.14, .03, .93, 0xf0cc91, "onion");
  for (const offset of [-.40, .40]) mesh.box(onion, 1.408, z + offset, 1.02, .008, .028, 0xca9f6c, "onion");
  for (const offset of [-.50, .50]) mesh.box(onion + offset, 1.408, z, .028, .008, .80, 0xca9f6c, "onion");
  if (!state.onionPlated) addOnion(mesh, onion - .08, 1.45, z + .12, "onion", state.chops);
  mesh.box(onion + .07, 1.47, z - .28, .34, .11, .15, 0xc5d5cd, "onion");
  mesh.box(onion + .34, 1.47, z - .28, .19, .087, .093, 0x58382d, "onion");

  const tray = PREP_STATION_X.noodleTray;
  mesh.shadow(tray + .06, 1.246, z + .04, .70, .54);
  mesh.box(tray, 1.275, z, 1.18, .075, .79, 0xcc6756, "noodleTray");
  mesh.box(tray, 1.319, z, 1.04, .018, .64, 0xf7dcc2, "noodleTray");
  if (state.noodleResult && !state.noodlesPlated) {
    const noodleColor = state.noodleResult === "Overcooked" ? 0xd59c54 : 0xffd16f;
    addNoodles(mesh, tray, 1.37, z, "noodleTray", 1.08, noodleColor);
  }

  const sesame = PREP_STATION_X.sesame;
  mesh.shadow(sesame + .09, 1.246, z + .05, .39, .33);
  mesh.cylinder(sesame, 1.48, z, .235, .48, 0xefc981, "sesame", 16);
  mesh.cylinder(sesame, 1.53, z, .244, .16, 0xffebc5, "sesame", 16);
  mesh.cylinder(sesame, 1.75, z, .244, .10, 0xd75b4d, "sesame", 16);
}

function addBowlNoodles(mesh, x, surfaceY, z, id) {
  const colors = [0xffd881, 0xf2ba60, 0xffe09a];
  for (let strand = 0; strand < 10; strand++) {
    const points = [];
    for (let step = 0; step <= 28; step++) {
      const t = step / 28;
      const phase = strand * .81;
      const sweep = Math.sin(t * Math.PI);
      const curl = 15 * t + phase;
      const dip = .035 * Math.cos(t * 16 + phase) + .020 * Math.sin(t * 28 + phase);
      points.push([
        x - .63 + strand * .097 + sweep * (.10 * Math.sin(curl) + .05 * Math.sin(25 * t - phase)),
        surfaceY - .057 + sweep * (.078 + dip) + .009 * Math.sin(phase),
        z + (t - .5) * (1.04 + .26 * Math.cos(phase)) + .07 * Math.sin(curl),
      ]);
    }
    mesh.tube(points, .025 + strand % 3 * .002, colors[strand % colors.length], id);
  }
}

function addChashu(mesh, x, surfaceY, z, id) {
  const slices = [
    { dx: .43, dz: -.25, rotation: -.22, scale: .94 },
    { dx: .48, dz: -.025, rotation: .02, scale: 1 },
    { dx: .36, dz: .23, rotation: .29, scale: 1.03 },
  ];
  const sides = 28;

  for (const [index, { dx, dz, rotation, scale }] of slices.entries()) {
    const centerY = surfaceY + .035 + index * .016;
    const cos = Math.cos(rotation), sin = Math.sin(rotation);
    const point = (localX, localZ, height) => [
      x + dx + localX * cos - localZ * sin,
      centerY + height + localX * .12 - localZ * .20,
      z + dz + localX * sin + localZ * cos,
    ];
    const ring = (step, radius, height, offsetX = 0, offsetZ = 0) => {
      const angle = step * 2 * Math.PI / sides;
      const edge = 1 + .064 * Math.sin(3 * angle + index) + .033 * Math.cos(7 * angle);
      return point(
        offsetX + .30 * scale * radius * edge * Math.cos(angle),
        offsetZ + .258 * scale * radius * edge * Math.sin(angle),
        height
      );
    };
    const crust = [0x99501e, 0xb3682e, 0x814221];
    const fat = [0xf9deb2, 0xf2c895, 0xffe5c3];
    const meat = [0xd39477, 0xe5aa8c, 0xeab798];

    for (let side = 0; side < sides; side++) {
      const next = side + 1;
      const edge = crust[(side * 7 + index) % crust.length];
      const upper = [ring(side, 1, .024), ring(next, 1, .024)];
      const peel = [ring(side, .89, .029), ring(next, .89, .029)];
      const core = [ring(side, .67, .031, -.034, .011), ring(next, .67, .031, -.034, .011)];
      mesh.surface([ring(side, .97, -.025), upper[0], upper[1], ring(next, .97, -.025)], edge, id);
      mesh.surface([upper[0], peel[0], peel[1], upper[1]], edge, id);
      mesh.surface([peel[0], core[0], core[1], peel[1]], fat[(side + index) % fat.length], id);
      mesh.surface([core[0], point(-.034, .011, .032), core[1]], meat[index], id);
    }

    // The fat seam crosses the off-center core and tapers at both ends.
    const vein = [[-.219, -.014], [-.15, -.036], [-.075, -.025], [-.013, .009], [.049, .019], [.096, .067]];
    const widths = [.003, .012, .014, .011, .009, .001];
    for (let step = 0; step < vein.length - 1; step++) {
      const [u, v] = vein[step], [nextU, nextV] = vein[step + 1];
      const width = widths[step], nextWidth = widths[step + 1];
      mesh.surface([point(u, v + width, .035), point(nextU, nextV + nextWidth, .035),
        point(nextU, nextV - nextWidth, .035), point(u, v - width, .035)], 0xf6d5ad, id);
    }
  }
}

function addScallionRings(mesh, x, surfaceY, z, id) {
  const greens = [0x428735, 0x60a841, 0x7ab74a, 0x98c85a];
  const lips = [0x9fcd69, 0xb4d981, 0xc9dd8a, 0xdfebaa];
  for (let index = 0; index < 18; index++) {
    const angle = index * 2.4;
    const scatter = .079 * Math.sqrt(index);
    const ringX = x + Math.cos(angle) * scatter;
    const ringZ = z + Math.sin(angle) * scatter * .67;
    const radius = .036 + (index * 7 % 11) * .0031;
    const elevation = surfaceY + .028 + (index % 4) * .012;
    const squash = .66 + (index % 5) * .071;
    const tilt = .22 * Math.sin(angle);
    const ringPoint = (side, width, y) => {
      const a = side * Math.PI * 2 / 12;
      const u = radius * width * Math.cos(a);
      const v = radius * width * Math.sin(a) * squash;
      return [ringX + u * Math.cos(angle) - v * Math.sin(angle),
        y + u * tilt, ringZ + u * Math.sin(angle) + v * Math.cos(angle)];
    };
    for (let side = 0; side < 12; side++) {
      const next = side + 1;
      const top = [ringPoint(side, 1, elevation), ringPoint(next, 1, elevation)];
      const hole = [ringPoint(side, .59, elevation), ringPoint(next, .59, elevation)];
      mesh.surface([ringPoint(side, .96, elevation - .026), top[0], top[1],
        ringPoint(next, .96, elevation - .026)], greens[index % greens.length], id);
      mesh.surface([top[0], hole[0], hole[1], top[1]], lips[index % lips.length], id);
      mesh.surface([hole[0], ringPoint(side, .59, elevation - .026),
        ringPoint(next, .59, elevation - .026), hole[1]], 0x57833d, id);
    }
  }
}

function addGlossyBroth(mesh, x, surfaceY, z, id) {
  mesh.cylinder(x, surfaceY - .012, z, .914, .022, 0xb67236, id, 40);
  mesh.cylinder(x, surfaceY - .005, z, .862, .011, 0xc48846, id, 40);
  mesh.lathe(x, z, [[.877, surfaceY + .001], [.906, surfaceY + .007],
    [.918, surfaceY + .003]], 0xe3a65c, id, 40);

  // Broken, tapered reflections leave open water between the noodles and toppings.
  const glints = [[-.70, -.22, .31, .015], [-.49, .59, .37, .027], [.02, .72, .22, .020],
    [-.23, -.59, .36, .028], [.15, -.66, .18, .012], [.55, .45, .15, .014]];
  for (const [dx, dz, length, width] of glints) {
    const point = (step, side, spread) => {
      const t = step / 8;
      return [x + dx + t * length, surfaceY + (spread === 1 ? .004 : .006),
        z + dz + .025 * Math.sin(t * Math.PI) + side * width * spread * Math.sin(t * Math.PI)];
    };
    for (let step = 0; step < 8; step++) {
      mesh.surface([point(step, 1, 1), point(step + 1, 1, 1),
        point(step + 1, -1, 1), point(step, -1, 1)], 0xe6af72, id);
      mesh.surface([point(step, 1, .40), point(step + 1, 1, .40),
        point(step + 1, -1, .40), point(step, -1, .40)], 0xffdaa0, id);
    }
  }

  for (let index = 0; index < 15; index++) {
    const angle = index * 2.4 + .3;
    const distance = .72 + (index % 3) * .042;
    const radius = .010 + (index * 3 % 7) * .0031;
    mesh.lathe(x + Math.cos(angle) * distance, z + Math.sin(angle) * distance,
      [[radius, surfaceY + .004], [radius * .82, surfaceY + .009],
        [radius * .55, surfaceY + .005]], 0xf3bf81, id, 10, .72);
  }
}

function buildBowl(mesh, state) {
  const table = state.served ? DINING_TABLES[state.guestTable] : null;
  const x = table ? table.x + table.guestSide * table.width * .24 : state.carrying ? 0 : PREP_STATION_X.bowl;
  const z = table ? table.z : state.carrying ? .57 : PREP_STATION_Z;
  const y = table ? 1.127 : state.carrying ? 1.07 : 1.235;
  const id = "bowl";
  const firstVertex = mesh.vertices.length;
  const ring = (profile, color) => {
    mesh.lathe(x, z, profile.map(([radius, height]) => [radius * 1.5, y + height * 1.15]), color, id, 40);
  };
  if (!state.served && !state.carrying) {
    mesh.shadow(x + .18, y + .012, z + .10, 1.51, 1.19, .33);
    mesh.box(x, y + .026, z, 2.53, .052, 1.93, 0x388778, id);
    mesh.box(x, y + .057, z, 2.44, .018, 1.85, 0x72b7a6, id);
    for (const side of [-1, 1]) {
      mesh.box(x + side * 1.17, y + .068, z, .026, .006, 1.79, 0xb8ddc5, id);
    }
    mesh.shadow(x + .06, y + .071, z + .08, 1.07, .86, .32);
  }
  ring([[0, .07], [.37, .07], [.38, .12], [.52, .18], [.68, .30],
    [.76, .44], [.74, .49]], 0xc94942);
  ring([[.574, .216], [.615, .247], [.632, .264]], 0xf28c69);
  ring([[.751, .418], [.766, .452], [.750, .495], [.681, .498], [.659, .469]], 0xfff2d4);
  ring([[.727, .497], [.709, .501], [.697, .501]], 0xd97561);
  ring([[.659, .469], [.608, .414], [.525, .324], [.413, .216], [0, .157]], 0xffe8c4);

  const surfaceY = y + .488;
  if (state.brothPlated) {
    mesh.ingredient = 1;
    addGlossyBroth(mesh, x, surfaceY, z, id);
  }
  if (state.noodlesPlated) {
    mesh.ingredient = 2;
    addBowlNoodles(mesh, x, surfaceY, z, id);
  }
  if (state.pork === "plated") {
    mesh.ingredient = 3;
    addChashu(mesh, x, surfaceY, z, id);
  }
  if (state.onionPlated) {
    mesh.ingredient = 4;
    addScallionRings(mesh, x - .23, surfaceY, z - .36, id);
  }
  if (state.sesamePlated) {
    mesh.ingredient = 5;
    for (let index = 0; index < 9; index++) {
      mesh.ellipsoid(x + Math.cos(index * 2.4) * .64, y + .57, z + Math.sin(index * 2.4) * .65,
        .029, .019, .019, 0xffefc1, id);
    }
  }
  mesh.ingredient = 0;

  // Scale the dish, ingredients, and mat around their shared position on the counter.
  for (let offset = firstVertex; offset < mesh.vertices.length; offset += VERTEX_SIZE) {
    mesh.vertices[offset] = x + (mesh.vertices[offset] - x) * BOWL_SCALE;
    mesh.vertices[offset + 1] = y + (mesh.vertices[offset + 1] - y) * BOWL_SCALE;
    mesh.vertices[offset + 2] = z + (mesh.vertices[offset + 2] - z) * BOWL_SCALE;
  }
}

function buildKitchen(state) {
  const mesh = new KitchenMesh();
  buildCustomer(mesh, state);
  buildRoom(mesh);
  buildStations(mesh, state);
  buildBowl(mesh, state);
  buildChef(mesh);
  return new Float32Array(mesh.vertices);
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader));
  }
  return shader;
}

class KitchenScene {
  constructor(canvas, markers, getControl) {
    this.canvas = canvas;
    this.markers = markers;
    this.getControl = getControl;
    this.hovered = "";
    this.active = "";
    this.nearby = "";
    this.chef = null;
    this.chefFacing = [0, 1];
    this.cameraYaw = 0;
    this.cameraPitch = .47;
    this.cameraForward = [0, 0, -1];
    this.cameraRight = [1, 0, 0];
    this.lookDrag = null;
    this.suppressClick = false;
    this.guest = { x: ENTRANCE.x, z: ENTRANCE.outsideZ };
    this.guestFacing = [0, 1];
    this.guestTravel = 0;
    this.guestSwing = 0;
    this.guestSeated = false;
    this.guestSpeech = canvas.parentElement.querySelector("#guest-speech");
    this.doorOpen = 0;
    this.doorFrame = null;
    this.carrying = false;
    this.chefTravel = 0;
    this.chefWalkWeight = 0;
    this.chefSettleFrame = null;
    this.chefTransforms = new Float32Array(CHEF_LIMB_COUNT * 4);
    this.chefBodyOffset = chefPose(0, 0, this.chefTransforms);
    this.stateKey = "";
    this.pixel = new Uint8Array(4);
    this.steam = canvas.parentElement.querySelectorAll(".steam");
    this.stationLabels = [...markers, ...canvas.parentElement.querySelectorAll("[data-anchor]")];
    this.reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    this.landingStart = LANDING_INGREDIENTS.map(() => null);
    this.landingOffset = new Float32Array(LANDING_INGREDIENTS.length);
    this.landingFrame = null;

    for (const marker of markers) {
      marker.addEventListener("click", () => this.setActive(marker.dataset.anchor));
    }
    this.gl = canvas.getContext("webgl", { alpha: true, antialias: true });
    if (this.gl) {
      this.setupGraphics();
      canvas.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || this.lookDrag) return;
        this.suppressClick = false;
        this.lookDrag = { id: event.pointerId, x: event.clientX, y: event.clientY, active: false };
      });
      canvas.addEventListener("pointermove", (event) => this.handleLookDrag(event));
      canvas.addEventListener("pointerleave", () => this.updateHover(""));
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
        canvas.addEventListener(type, (event) => {
          if (this.lookDrag?.id !== event.pointerId) return;
          this.suppressClick = this.lookDrag.active;
          this.lookDrag = null;
          canvas.classList.remove("is-looking");
        });
      }
      // Up can land outside the canvas when a press never turned into a drag.
      window.addEventListener("pointerup", (event) => {
        if (this.lookDrag?.id === event.pointerId) this.lookDrag = null;
      });
      canvas.addEventListener("click", (event) => {
        if (this.suppressClick) {
          this.suppressClick = false;
          return;
        }
        this.controlFor(this.objectAt(event))?.click();
      });
    } else {
      document.getElementById("graphics-error").hidden = false;
    }

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
  }

  setupGraphics() {
    const gl = this.gl;
    const vertex = compileShader(gl, gl.VERTEX_SHADER, `
      attribute vec3 position;
      attribute vec3 paint;
      attribute float objectId;
      attribute float opacity;
      attribute float ingredient;
      uniform vec3 target;
      uniform vec3 right;
      uniform vec3 up;
      uniform vec3 back;
      uniform vec2 viewScale;
      uniform vec2 chefPosition;
      uniform vec2 chefFacing;
      uniform vec2 guestPosition;
      uniform vec2 guestFacing;
      uniform float guestSwing;
      uniform float doorOpen;
      uniform bool carrying;
      uniform vec4 chefRig[${CHEF_LIMB_COUNT}];
      uniform float chefBodyOffset;
      uniform float landing[5];
      uniform bool picking;
      varying vec3 color;
      varying float pick;
      varying float alpha;
      void main() {
        vec3 point = position - target;
        if (objectId == ${KITCHEN_OBJECTS.indexOf("chef") + 1}.0) {
          vec3 local = position;
          if (ingredient > 0.0) {
            vec4 joint = chefRig[int(ingredient) - 1];
            local.yz = vec2(local.y * joint.z - local.z * joint.w,
                            local.y * joint.w + local.z * joint.z) + joint.xy;
          } else {
            local.y += chefBodyOffset;
          }
          point = vec3(local.x * chefFacing.y + local.z * chefFacing.x + chefPosition.x,
                       local.y,
                       local.z * chefFacing.y - local.x * chefFacing.x + chefPosition.y) - target;
        } else if (objectId == ${KITCHEN_OBJECTS.indexOf("customer") + 1}.0) {
          vec3 local = position;
          if (ingredient > 0.0) {
            bool arm = ingredient > 2.0;
            float pivot = arm ? 1.72 : .94;
            float side = (ingredient == 1.0 || ingredient == 4.0) ? -1.0 : 1.0;
            float angle = guestSwing * side * (arm ? .30 : .38);
            float y = local.y - pivot;
            local.yz = vec2(pivot + y * cos(angle) - local.z * sin(angle),
                            y * sin(angle) + local.z * cos(angle));
          }
          point = vec3(local.x * guestFacing.y + local.z * guestFacing.x + guestPosition.x,
                       local.y,
                       local.z * guestFacing.y - local.x * guestFacing.x + guestPosition.y) - target;
        } else if (objectId == ${KITCHEN_OBJECTS.indexOf("entrance") + 1}.0 && ingredient > 0.0) {
          float side = ingredient == 1.0 ? -1.0 : 1.0;
          vec2 hinge = vec2(${ENTRANCE.x} + side * ${ENTRANCE.halfWidth}, ${ENTRANCE.z});
          vec2 relative = position.xz - hinge;
          float angle = side * 1.48 * doorOpen;
          point.xz = hinge + vec2(relative.x * cos(angle) - relative.y * sin(angle),
                                  relative.x * sin(angle) + relative.y * cos(angle)) - target.xz;
        } else if (!picking) {
          if (ingredient == 1.0) point.y += landing[0];
          if (ingredient == 2.0) point.y += landing[1];
          if (ingredient == 3.0) point.y += landing[2];
          if (ingredient == 4.0) point.y += landing[3];
          if (ingredient == 5.0) point.y += landing[4];
        }
        if (carrying && objectId == ${KITCHEN_OBJECTS.indexOf("bowl") + 1}.0) {
          point.xz = vec2(position.x * chefFacing.y + position.z * chefFacing.x,
                          position.z * chefFacing.y - position.x * chefFacing.x) + chefPosition - target.xz;
        }
        float depth = -dot(point, back);
        gl_Position = vec4(dot(point, right) * viewScale.x, dot(point, up) * viewScale.y,
                           depth * ${(CAMERA_FAR + CAMERA_NEAR) / (CAMERA_FAR - CAMERA_NEAR)}
                             - ${2 * CAMERA_FAR * CAMERA_NEAR / (CAMERA_FAR - CAMERA_NEAR)}, depth);
        color = paint;
        pick = objectId;
        alpha = opacity;
      }`);
    const fragment = compileShader(gl, gl.FRAGMENT_SHADER, `
      precision mediump float;
      uniform bool picking;
      uniform float hovered;
      varying vec3 color;
      varying float pick;
      varying float alpha;
      void main() {
        if (picking) {
          if (alpha < 1.0 && pick < 0.5) discard;
          gl_FragColor = vec4(pick / 255.0, 0.0, 0.0, 1.0);
        } else {
          if (alpha < 0.003) discard;
          vec3 highlight = hovered > 0.0 && abs(pick - hovered) < 0.5
            ? vec3(0.03, 0.10, 0.075) : vec3(0.0);
          gl_FragColor = vec4(color + highlight, alpha);
        }
      }`);
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);

    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    const attributes = [["position", 3, 0], ["paint", 3, 3], ["objectId", 1, 6],
      ["opacity", 1, 7], ["ingredient", 1, 8]];
    for (const [name, size, offset] of attributes) {
      const attribute = gl.getAttribLocation(program, name);
      gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, VERTEX_SIZE * 4, offset * 4);
      gl.enableVertexAttribArray(attribute);
    }
    this.cameraEyeUniform = gl.getUniformLocation(program, "target");
    this.cameraRightUniform = gl.getUniformLocation(program, "right");
    this.cameraUpUniform = gl.getUniformLocation(program, "up");
    this.cameraBackUniform = gl.getUniformLocation(program, "back");
    this.viewScale = gl.getUniformLocation(program, "viewScale");
    this.picking = gl.getUniformLocation(program, "picking");
    this.hoverUniform = gl.getUniformLocation(program, "hovered");
    this.landingUniform = gl.getUniformLocation(program, "landing[0]");
    this.chefUniform = gl.getUniformLocation(program, "chefPosition");
    this.chefFacingUniform = gl.getUniformLocation(program, "chefFacing");
    this.guestUniform = gl.getUniformLocation(program, "guestPosition");
    this.guestFacingUniform = gl.getUniformLocation(program, "guestFacing");
    this.guestSwingUniform = gl.getUniformLocation(program, "guestSwing");
    this.doorUniform = gl.getUniformLocation(program, "doorOpen");
    this.carryUniform = gl.getUniformLocation(program, "carrying");
    this.chefRigUniform = gl.getUniformLocation(program, "chefRig[0]");
    this.chefBodyOffsetUniform = gl.getUniformLocation(program, "chefBodyOffset");
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DITHER);

    this.framebuffer = gl.createFramebuffer();
    // An off-screen pass stores the frontmost object's ID at each pixel.
    this.pickTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.pickTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.pickTexture, 0);
    this.pickDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.pickDepth);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.pickDepth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  resize() {
    const { canvas, gl } = this;
    const { width, height } = canvas.getBoundingClientRect();
    if (width === 0 || height === 0) return;
    const zoom = 1 / Math.tan(CAMERA_FOV / 2);
    this.scale = [zoom * height / width, zoom];
    this.updateCamera();
    if (!gl) return;

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2fv(this.viewScale, this.scale);
    gl.bindTexture(gl.TEXTURE_2D, this.pickTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.pickDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, canvas.width, canvas.height);
    this.drawScene();
  }

  rotateCamera(yaw, pitch) {
    this.cameraYaw = (this.cameraYaw + yaw) % (2 * Math.PI);
    this.cameraPitch = Math.min(1.10, Math.max(.14, this.cameraPitch + pitch));
    this.updateCamera();
    this.drawScene();
  }

  handleLookDrag(event) {
    const drag = this.lookDrag;
    if (!drag || drag.id !== event.pointerId) {
      if (event.pointerType !== "touch") this.updateHover(this.objectAt(event));
      return;
    }
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.active) {
      if (Math.hypot(dx, dy) < 4) return;
      drag.active = true;
      this.canvas.setPointerCapture(event.pointerId);
      this.canvas.classList.add("is-looking");
      this.updateHover("");
    }
    drag.x = event.clientX;
    drag.y = event.clientY;
    this.rotateCamera(dx * .006, dy * .005);
  }

  updateCamera() {
    const { x, z } = this.chef ?? { x: 0, z: -.52 };
    const yaw = this.cameraYaw;
    const pitch = this.cameraPitch;
    this.cameraForward = [Math.sin(yaw), 0, -Math.cos(yaw)];
    const [forwardX, , forwardZ] = this.cameraForward;
    const look = [forwardX * Math.cos(pitch), -Math.sin(pitch), forwardZ * Math.cos(pitch)];
    const offsetX = -look[0], offsetZ = -look[2];
    const remainingX = offsetX < 0 ? ROOM.left + .09 - x : ROOM.right - .09 - x;
    const remainingZ = offsetZ < 0 ? ROOM.back + .09 - z : ROOM.front - .09 - z;
    const distance = Math.min(CAMERA_FOLLOW_DISTANCE,
      offsetX ? remainingX / offsetX : Infinity,
      offsetZ ? remainingZ / offsetZ : Infinity);
    // Raise the camera as its follow distance shortens near a wall.
    this.cameraEye = [x + offsetX * distance,
      Math.min(CEILING_HEIGHT - .20, CAMERA_SHOULDER - look[1] * distance + (CAMERA_FOLLOW_DISTANCE - distance) * .25),
      z + offsetZ * distance];
    const target = [x + forwardX * .7, CAMERA_SHOULDER, z + forwardZ * .7];
    this.cameraBack = unit(subtract(this.cameraEye, target));
    this.cameraRight = unit(cross([0, 1, 0], this.cameraBack));
    this.cameraUp = cross(this.cameraBack, this.cameraRight);

    for (const marker of this.stationLabels) this.placeLabel(marker, KITCHEN_ANCHORS[marker.dataset.anchor]);
    this.positionGuestSpeech();
  }

  positionGuestSpeech() {
    if (!this.guestSpeech.hidden) {
      this.placeLabel(this.guestSpeech, [this.guest.x, this.guestSeated ? 2.55 : 2.94, this.guest.z]);
    }
  }

  revealGuestSpeech() {
    this.positionGuestSpeech();
    if (this.chef && this.guestSpeech.classList.contains("is-offscreen")) {
      const yaw = Math.atan2(this.guest.x - this.chef.x, this.chef.z - this.guest.z);
      this.rotateCamera(yaw - this.cameraYaw, .47 - this.cameraPitch);
    }
  }

  placeLabel(element, world) {
    const position = this.project(world);
    element.classList.toggle("is-offscreen", !position || Math.abs(position.x) > .94 || Math.abs(position.y) > .91);
    if (!position) return;
    element.style.setProperty("--marker-x", `${50 + position.x * 50}%`);
    element.style.setProperty("--marker-y", `${50 - position.y * 50}%`);
  }

  project(world) {
    if (!this.scale) return null;
    const point = subtract(world, this.cameraEye);
    const depth = -dot(point, this.cameraBack);
    if (depth <= CAMERA_NEAR) return null;
    return {
      x: dot(point, this.cameraRight) * this.scale[0] / depth,
      y: dot(point, this.cameraUp) * this.scale[1] / depth,
    };
  }

  update(state) {
    this.updateHover(this.hovered);
    const key = JSON.stringify(state);
    if (key === this.stateKey) return;
    this.stateKey = key;
    this.carrying = state.carrying;
    this.guestSeated = state.guestSeated;
    this.positionGuestSpeech();
    this.chefBodyOffset = chefPose(this.chefTravel, this.chefWalkWeight, this.chefTransforms, this.carrying);
    this.steam[0].hidden = !state.noodleCooking || state.served || !this.gl;
    this.steam[1].hidden = state.pork !== "cooking" || state.served || !this.gl;
    if (!this.gl) return;
    const vertices = buildKitchen(state);
    const gl = this.gl;
    this.vertexCount = vertices.length / VERTEX_SIZE;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
    this.drawScene();
  }

  drawScene() {
    this.draw(true);
    this.draw(false);
  }

  moveGuest(position, facing, walking = false) {
    const distance = Math.hypot(position.x - this.guest.x, position.z - this.guest.z);
    this.guestTravel = (this.guestTravel + distance) % CHEF_STRIDE;
    this.guestSwing = walking && !this.reducedMotion.matches ? Math.sin(this.guestTravel / CHEF_STRIDE * Math.PI * 2) : 0;
    this.guest = position;
    this.guestFacing = facing;
    this.positionGuestSpeech();
    this.drawScene();
  }

  swingDoor(open) {
    if (this.doorFrame !== null) cancelAnimationFrame(this.doorFrame);
    const from = this.doorOpen;
    const to = Number(open);
    if (this.reducedMotion.matches) {
      this.doorFrame = null;
      this.doorOpen = to;
      this.drawScene();
      return;
    }
    const start = document.timeline.currentTime ?? 0;
    const swing = (time) => {
      const progress = Math.min(1, (time - start) / 360);
      this.doorOpen = from + (to - from) * (1 - (1 - progress) ** 2);
      this.drawScene();
      this.doorFrame = progress < 1 ? requestAnimationFrame(swing) : null;
    };
    this.doorFrame = requestAnimationFrame(swing);
  }

  moveChef(position, facing) {
    const previous = this.chef;
    this.chef = position;
    this.chefFacing = facing;
    if (this.chefSettleFrame !== null) {
      cancelAnimationFrame(this.chefSettleFrame);
      this.chefSettleFrame = null;
    }
    const traveled = previous ? Math.hypot(position.x - previous.x, position.z - previous.z) : 0;
    if (this.reducedMotion.matches) {
      this.chefWalkWeight = 0;
    } else {
      this.chefTravel = (this.chefTravel + traveled) % CHEF_STRIDE;
      this.chefWalkWeight = Math.min(1, this.chefWalkWeight + traveled / .22);
    }
    this.chefBodyOffset = chefPose(this.chefTravel, this.chefWalkWeight, this.chefTransforms, this.carrying);
    this.updateCamera();
    this.updateHover(this.hovered);
    this.drawScene();
  }

  stopChef() {
    if (!this.chefWalkWeight || this.chefSettleFrame !== null) return;
    const start = document.timeline.currentTime ?? 0;
    const weight = this.chefWalkWeight;
    const settle = (time) => {
      const remaining = this.reducedMotion.matches ? 0 : Math.max(0, 1 - (time - start) / CHEF_SETTLE_MS);
      this.chefWalkWeight = weight * remaining ** 2;
      this.chefBodyOffset = chefPose(this.chefTravel, this.chefWalkWeight, this.chefTransforms, this.carrying);
      this.drawScene();
      this.chefSettleFrame = remaining ? requestAnimationFrame(settle) : null;
    };
    this.chefSettleFrame = requestAnimationFrame(settle);
  }

  setNearby(object) {
    if (object === this.nearby) return;
    this.nearby = object;
    for (const marker of this.markers) {
      marker.classList.toggle("is-nearby", marker.dataset.anchor === object);
    }
  }

  draw(pick = false) {
    if (!this.vertexCount) return;
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, pick ? this.framebuffer : null);
    if (pick) gl.disable(gl.BLEND);
    else gl.enable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(this.picking, Number(pick));
    gl.uniform3fv(this.cameraEyeUniform, this.cameraEye);
    gl.uniform3fv(this.cameraRightUniform, this.cameraRight);
    gl.uniform3fv(this.cameraUpUniform, this.cameraUp);
    gl.uniform3fv(this.cameraBackUniform, this.cameraBack);
    const highlighted = this.hovered || this.active;
    gl.uniform1f(this.hoverUniform, highlighted === "bowl" ? 0 : KITCHEN_OBJECTS.indexOf(highlighted) + 1);
    gl.uniform1fv(this.landingUniform, this.landingOffset);
    gl.uniform2f(this.chefUniform, this.chef.x, this.chef.z);
    gl.uniform2fv(this.chefFacingUniform, this.chefFacing);
    gl.uniform2f(this.guestUniform, this.guest.x, this.guest.z);
    gl.uniform2fv(this.guestFacingUniform, this.guestFacing);
    gl.uniform1f(this.guestSwingUniform, this.guestSwing);
    gl.uniform1f(this.doorUniform, this.doorOpen);
    gl.uniform1i(this.carryUniform, Number(this.carrying));
    gl.uniform4fv(this.chefRigUniform, this.chefTransforms);
    gl.uniform1f(this.chefBodyOffsetUniform, this.chefBodyOffset);
    gl.drawArrays(gl.TRIANGLES, 0, this.vertexCount);
  }

  land(ingredient) {
    if (!this.gl || this.reducedMotion.matches) return;
    const index = LANDING_INGREDIENTS.indexOf(ingredient);
    this.landingStart[index] = document.timeline.currentTime ?? 0;
    this.landingOffset[index] = (index === 0 ? -.18 : .63) * BOWL_SCALE;
    if (this.landingFrame === null) {
      this.landingFrame = requestAnimationFrame((time) => this.animateLanding(time));
    }
  }

  animateLanding(time) {
    this.landingFrame = null;
    if (this.reducedMotion.matches) {
      this.finishLanding();
    } else {
      for (const [index, start] of this.landingStart.entries()) {
        if (start === null) continue;
        const progress = Math.max(0, (time - start) / LANDING_MS);
        if (progress >= 1) {
          this.landingOffset[index] = 0;
          this.landingStart[index] = null;
        } else {
          this.landingOffset[index] = (index === 0 ? -.18 : .63) * BOWL_SCALE * (1 - progress) ** 2;
        }
      }
      if (this.landingStart.some((start) => start !== null)) {
        this.landingFrame = requestAnimationFrame((next) => this.animateLanding(next));
      }
    }
    this.draw();
  }

  finishLanding() {
    if (this.landingFrame !== null) cancelAnimationFrame(this.landingFrame);
    this.landingFrame = null;
    this.landingStart.fill(null);
    this.landingOffset.fill(0);
  }

  objectAt(event) {
    const { canvas, gl } = this;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((event.clientX - rect.left) * canvas.width / rect.width);
    const y = canvas.height - 1 - Math.floor((event.clientY - rect.top) * canvas.height / rect.height);
    if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return "";
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.pixel);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return KITCHEN_OBJECTS[this.pixel[0] - 1] ?? "";
  }

  controlFor(object) {
    const control = this.getControl(object);
    return control && !control.disabled && !control.hidden ? control : null;
  }

  setActive(object) {
    if (this.active === object) return;
    this.active = object;
    for (const marker of this.markers) {
      marker.classList.toggle("is-active", marker.dataset.anchor === object);
    }
    this.draw();
  }

  updateHover(object) {
    const hovered = this.controlFor(object) ? object : "";
    if (hovered === this.hovered) return;
    this.hovered = hovered;
    this.canvas.style.cursor = hovered ? "pointer" : "";
    for (const marker of this.markers) {
      marker.classList.toggle("highlighted", marker.dataset.anchor === hovered);
    }
    this.draw();
  }
}
