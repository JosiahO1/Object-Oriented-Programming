"use strict";

const KITCHEN_OBJECTS = [
  "customer", "noodle", "broth", "pork", "onion", "noodleTray", "sesame", "bowl",
];

const KITCHEN_ANCHORS = {
  customer: [0.85, 3.10, -2.78],
  noodle: [-3.77, 1.29, 1.91],
  broth: [-1.55, 1.24, 2.00],
  pork: [1.97, 1.33, 1.89],
  onion: [4.11, 1.29, 1.96],
  noodleTray: [-2.71, 1.21, 3.46],
  sesame: [3.51, 1.22, 3.46],
  bowl: [0.57, 1.12, 3.45],
  noodleSteam: [-3.65, 2.12, 1.20],
  porkSteam: [1.42, 1.73, 1.15],
};

const LANDING_INGREDIENTS = ["broth", "noodles", "pork", "onion", "sesame"];
const LANDING_MS = 340;
const BOWL_SCALE = .52;
const VERTEX_SIZE = 9;

const subtract = (a, b) => a.map((value, index) => value - b[index]);
const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
const cross = ([ax, ay, az], [bx, by, bz]) => [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
const unit = (vector) => {
  const length = Math.hypot(...vector);
  return length === 0 ? vector : vector.map((value) => value / length);
};

const cameraTarget = [0.05, 1.68, 0.55];
const cameraBack = unit([0.24, 0.69, 0.93]);
const cameraRight = unit(cross([0, 1, 0], cameraBack));
const cameraUp = cross(cameraBack, cameraRight);
const keyLight = unit([-0.72, 1, 0.69]);
const lanternPositions = [[-2.78, 3.21, -3.78], [3.22, 3.21, -3.78]];

class KitchenMesh {
  constructor() {
    this.vertices = [];
    this.ingredient = 0;
  }

  surface(points, paint, object = "") {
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
        this.vertices.push(...point, ...color, id, 1, this.ingredient);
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

  box(x, y, z, width, height, depth, color, object) {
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
      this.surface(face, color, object);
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

function addWoodTop(mesh, x, y, z, width, depth) {
  const boards = [0xf3d9a8, 0xeccb99, 0xefd3a1, 0xf8e0b3, 0xedce9f];
  const spacing = depth / boards.length;
  for (const [index, color] of boards.entries()) {
    const boardZ = z + (index - 2) * spacing;
    mesh.box(x, y, boardZ, width, .026, spacing - .012, color);
    for (let grain = 0; grain < 3; grain++) {
      const offset = (grain - 1) * .24 + Math.cos(index * 1.7 + grain) * .06;
      const length = width * (.16 + .065 * ((index + grain) % 3));
      mesh.box(x + offset * width, y + .014, boardZ + (grain - 1) * spacing * .23,
        length, .003, .014, grain === 1 ? 0xdfbc87 : 0xd5af7d);
    }
  }
}

function buildBacksplash(mesh) {
  const spacing = .61;
  const span = spacing * 19;
  const paints = [0xfff3db, 0xe9e5d3, 0xf9eed9, 0xfff8e6];
  mesh.box(0, 1.85, -4.47, 11.63, 1.30, .055, 0xb3beb2);
  for (let row = 0; row < 4; row++) {
    const stagger = row % 2 / 2;
    for (let column = 0; column < (stagger ? 20 : 19); column++) {
      const left = Math.max(0, (column - stagger) * spacing);
      const right = Math.min(span, (column + 1 - stagger) * spacing);
      const x = (left + right - span) / 2;
      const y = 1.37 + row * .32;
      const width = right - left - .024;
      mesh.box(x, y, -4.438, width, .292, .043, paints[(column * 7 + row * 5) % paints.length]);
      mesh.box(x, y + .12, -4.415, width - .035, .021, .009, 0xfffaeb);
    }
  }
  mesh.box(0, 2.53, -4.414, 11.69, .069, .095, 0x64a69b);
}

function buildRoom(mesh) {
  const box = mesh.box.bind(mesh);
  const cylinder = mesh.cylinder.bind(mesh);
  box(0, -.22, -.27, 11.8, .44, 9.05, 0x8bb9ac);
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 12; col++) {
      const paint = (row + col) % 2 === 0 ? 0xfcf1dd : 0xcce6da;
      box((col - 5.5) * .97, .008, row - 4.25, .95, .024, .98, paint);
    }
  }

  mesh.shadow(.42, .025, -1.85, 4.1, 1.45, .26);
  mesh.shadow(.12, .027, 2.25, 5.65, 1.98, .28);

  box(0, 1.86, -4.62, 11.75, 3.76, .25, 0xf7f1dd);
  box(0, .62, -4.47, 11.59, 1.25, .11, 0x3f9b90);
  box(0, 1.28, -4.41, 11.69, .12, .12, 0xb7dfca);
  box(0, 3.69, -4.43, 11.77, .21, .24, 0x468d84);
  box(-5.75, 1.57, -3.06, .24, 3.15, 2.96, 0xf5e3c9);
  box(-5.60, .57, -3.04, .08, 1.14, 2.94, 0x5aa99b);
  buildBacksplash(mesh);
  for (const x of [-5.64, -2.12, 2.70, 5.72]) {
    box(x, 1.88, -4.39, .16, 3.57, .16, 0x94c4b1);
  }

  // Shelves and dishes behind the customer.
  for (const y of [1.76, 2.54]) {
    box(-3.84, y, -4.12, 2.63, .13, .58, 0xc78d6c);
    for (let index = 0; index < 4; index++) {
      const x = -4.79 + index * .62;
      const color = [0xf2d080, 0xe86b56, 0xfff8df, 0x55a696][index];
      cylinder(x, y + .17, -4.05, .19, .20, color, "", 16);
      cylinder(x, y + .29, -4.05, .2, .04, 0xfff4d9, "", 16);
    }
  }
  box(4.19, 2.26, -4.42, 2.17, 1.47, .10, 0x478c82);
  for (let index = 0; index < 3; index++) {
    const x = 3.55 + index * .64;
    box(x, 2.28, -4.35, .48, 1.20, .05, 0xfff1cb);
    for (const offset of [.30, 0, -.29]) {
      box(x, 2.26 + offset, -4.31, .26, .039, .025, 0xc65f51);
    }
  }

  // Hanging cloth and lanterns use the same world depth as the walls.
  box(.16, 3.22, -4.32, 3.91, .07, .10, 0x286e66);
  for (let index = 0; index < 4; index++) {
    const x = -1.29 + index * .96;
    box(x, 2.81, -4.31, .9, .75, .08, 0xd64f45);
    box(x, 2.46, -4.25, .9, .07, .035, 0xf9ddae);
  }
  // A cream stripe on each curtain panel catches the daylight.
  for (let index = 0; index < 4; index++) {
    box(-1.29 + index * .96, 2.56, -4.256, .90, .045, .026, 0xffe8bd);
  }
  for (const [x, y, z] of lanternPositions) {
    cylinder(x, y + .28, z, .032, .37, 0x347c72);
    mesh.ellipsoid(x, y, z, .27, .28, .27, 0xfff3cc);
    for (const offset of [-.19, .18]) cylinder(x, y + offset, z, .215, .038, 0xe88a69, "", 20);
    cylinder(x, y, z, .272, .018, 0xf5c27e, "", 24);
  }

  // Customer counter and the kitchen island.
  box(.45, .54, -1.92, 6.9, 1.01, .99, 0x5ea89b);
  box(.45, 1.10, -1.92, 7.12, .20, 1.19, 0xe9c495);
  addWoodTop(mesh, .45, 1.198, -1.92, 7.10, 1.17);
  box(.45, .76, -1.40, 6.68, .06, .06, 0xacd6bb);
  box(0, .55, 2.13, 9.97, 1.01, 2.88, 0x4c9f93);
  box(0, .16, 2.17, 10.14, .17, 2.90, 0x407f78);
  box(0, 1.09, 2.12, 10.24, .26, 3.14, 0xe8c392);
  addWoodTop(mesh, 0, 1.225, 2.12, 10.20, 3.10);
  box(0, 1.175, 3.694, 10.18, .023, .023, 0xfff0c8);
  for (let index = 0; index < 5; index++) {
    const x = (index - 2) * 1.92;
    box(x, .62, 3.58, 1.72, .49, .07, 0x79b7a7);
    box(x, .81, 3.63, .36, .053, .047, 0xf8dba9);
  }
  for (const x of [-4.92, 4.92]) box(x, .56, 3.60, .10, .74, .07, 0x4b9088);
  for (const x of [-4.26, 4.56]) {
    cylinder(x, .44, -1.95, .39, .16, 0xe96d5e);
    cylinder(x, .22, -1.95, .12, .39, 0x519b8e);
    cylinder(x, .06, -1.95, .34, .09, 0xd77865);
  }
}

function buildCustomer(mesh, state) {
  const x = .85, z = -2.78, id = "customer";
  const jacket = 0x76864f, skin = 0xe4a87d, hair = 0x422b2b;
  for (const side of [-1, 1]) {
    const leg = x + side * .17;
    mesh.box(leg, .51, z, .28, .90, .32, 0x473e3b, id);
    mesh.box(leg, .13, z + .09, .30, .19, .51, 0x573634, id);
    mesh.rod([x + side * .37, 1.72, z], [x + side * .50, 1.23, z + .29], .13, jacket, id);
    mesh.ellipsoid(x + side * .51, 1.19, z + .31, .12, .13, .11, skin, id);
  }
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
  const stove = (x, id, cooking = false) => {
    mesh.shadow(x + .12, 1.246, 1.30, 1.14, .74);
    mesh.box(x, 1.31, 1.23, 1.85, .16, 1.09, 0x425c59, id);
    mesh.box(x, 1.40, 1.20, 1.67, .065, .90, 0x7c9791, id);
    mesh.box(x, 1.36, 1.78, 1.59, .025, .035, 0xc2d2c5, id);
    mesh.box(x + .57, 1.311, 1.80, .21, .064, .055, 0x304f4b, id);
    mesh.box(x - .53, 1.315, 1.802, .102, .055, .035, cooking ? 0xff9853 : 0x8ba39b, id);
  };

  stove(-3.65, "noodle", state.noodleCooking);
  mesh.cylinder(-3.65, 1.465, 1.20, .63, .09, 0x395552, "noodle");
  mesh.cylinder(-3.65, 1.506, 1.20, .572, .018, state.noodleCooking ? 0xff9a52 : 0x65837c, "noodle");
  mesh.lathe(-3.65, 1.20, [[.47, 1.47], [.52, 1.55], [.55, 2.00], [.59, 2.02],
    [.59, 2.08], [.52, 2.08], [.49, 1.59], [0, 1.59]], 0x35a999, "noodle");
  mesh.lathe(-3.65, 1.20, [[.586, 2.046], [.593, 2.082], [.521, 2.084]], 0xc0ebd4, "noodle");
  mesh.cylinder(-3.65, 1.924, 1.20, .51, .036, 0x80c7b7, "noodle");
  mesh.box(-4.26, 1.93, 1.20, .34, .09, .23, 0x345b56, "noodle");
  mesh.box(-3.04, 1.93, 1.20, .34, .09, .23, 0x345b56, "noodle");
  if (state.noodleCooking) {
    addNoodles(mesh, -3.65, 1.978, 1.20, "noodle", .95);
    for (const [x, z, size] of [[-.29, .15, .062], [.14, -.22, .076], [.29, .10, .049]]) {
      mesh.ellipsoid(-3.65 + x, 1.984 + size * .3, 1.20 + z, size, size * .58, size,
        0xb6d1b6, "noodle");
    }
  }

  stove(-1.23, "broth");
  mesh.lathe(-1.23, 1.20, [[.41, 1.44], [.52, 1.55], [.50, 1.89], [.54, 1.96],
    [.47, 1.985], [.43, 1.60], [0, 1.60]], 0xdb6655, "broth");
  mesh.cylinder(-1.23, 1.91, 1.20, .455, .036, state.brothSelected ? 0xe8ad59 : 0xbd884f, "broth");
  mesh.rod([-1.30, 1.96, 1.26], [-.845, 2.29, .90], .046, 0xe1c7a2, "broth");
  mesh.ellipsoid(-1.32, 1.954, 1.27, .13, .062, .10, 0xe1c7a2, "broth");

  stove(1.15, "pork", state.pork === "cooking");
  mesh.box(1.15, 1.49, 1.19, 1.47, .16, .83, 0x3c5b55, "pork");
  for (let index = 0; index < 6; index++) {
    mesh.box(1.15, 1.59, .87 + index * .123, 1.39, .047, .065,
      state.pork === "cooking" ? 0xba7158 : 0x89aaa0, "pork");
  }
  const porkReady = state.pork === "ready" || state.pork === "plated";
  if (state.pork !== "plated") addPork(mesh, 1.15, 1.68, 1.17, "pork", 1.12, porkReady);

  mesh.shadow(3.67, 1.246, 1.28, 1.13, .74);
  mesh.box(3.57, 1.31, 1.21, 1.75, .145, 1.03, 0xb9845e, "onion");
  mesh.box(3.57, 1.391, 1.21, 1.62, .03, .93, 0xf0cc91, "onion");
  for (const z of [.81, 1.61]) mesh.box(3.57, 1.408, z, 1.45, .008, .028, 0xca9f6c, "onion");
  for (const x of [2.86, 4.28]) mesh.box(x, 1.408, 1.21, .028, .008, .80, 0xca9f6c, "onion");
  if (!state.onionPlated) addOnion(mesh, 3.48, 1.45, 1.33, "onion", state.chops);
  mesh.box(3.71, 1.47, .93, .48, .11, .15, 0xc5d5cd, "onion");
  mesh.box(4.07, 1.47, .93, .25, .087, .093, 0x58382d, "onion");

  mesh.shadow(-2.63, 1.246, 2.81, .87, .54);
  mesh.box(-2.71, 1.275, 2.77, 1.43, .075, .79, 0xcc6756, "noodleTray");
  mesh.box(-2.71, 1.319, 2.77, 1.26, .018, .64, 0xf7dcc2, "noodleTray");
  if (state.noodleResult && !state.noodlesPlated) {
    const noodleColor = state.noodleResult === "Overcooked" ? 0xd59c54 : 0xffd16f;
    addNoodles(mesh, -2.71, 1.37, 2.77, "noodleTray", 1.08, noodleColor);
  }

  mesh.shadow(3.51, 1.246, 2.82, .39, .33);
  mesh.cylinder(3.42, 1.48, 2.77, .235, .48, 0xefc981, "sesame", 16);
  mesh.cylinder(3.42, 1.53, 2.77, .244, .16, 0xffebc5, "sesame", 16);
  mesh.cylinder(3.42, 1.75, 2.77, .244, .10, 0xd75b4d, "sesame", 16);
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
  const x = state.served ? .85 : .57, z = state.served ? -1.92 : 2.74;
  const y = state.served ? 1.205 : 1.235;
  const id = "bowl";
  const firstVertex = mesh.vertices.length;
  const ring = (profile, color) => {
    mesh.lathe(x, z, profile.map(([radius, height]) => [radius * 1.5, y + height * 1.15]), color, id, 40);
  };
  if (!state.served) {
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
  buildRoom(mesh);
  buildCustomer(mesh, state);
  buildStations(mesh, state);
  buildBowl(mesh, state);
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
    this.stateKey = "";
    this.pixel = new Uint8Array(4);
    this.steam = canvas.parentElement.querySelectorAll(".steam");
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
      canvas.addEventListener("pointermove", (event) => {
        if (event.pointerType !== "touch") this.updateHover(this.objectAt(event));
      });
      canvas.addEventListener("pointerleave", () => this.updateHover(""));
      canvas.addEventListener("click", (event) => {
        const object = this.objectAt(event);
        if (object) this.setActive(object);
        this.controlFor(object)?.click();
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
      uniform float landing[5];
      uniform bool picking;
      varying vec3 color;
      varying float pick;
      varying float alpha;
      void main() {
        vec3 point = position - target;
        if (!picking) {
          if (ingredient == 1.0) point.y += landing[0];
          if (ingredient == 2.0) point.y += landing[1];
          if (ingredient == 3.0) point.y += landing[2];
          if (ingredient == 4.0) point.y += landing[3];
          if (ingredient == 5.0) point.y += landing[4];
        }
        gl_Position = vec4(dot(point, right) * viewScale.x, dot(point, up) * viewScale.y,
                           -dot(point, back) / 20.0, 1.0);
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
          if (alpha < 1.0) discard;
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
    gl.uniform3fv(gl.getUniformLocation(program, "target"), cameraTarget);
    gl.uniform3fv(gl.getUniformLocation(program, "right"), cameraRight);
    gl.uniform3fv(gl.getUniformLocation(program, "up"), cameraUp);
    gl.uniform3fv(gl.getUniformLocation(program, "back"), cameraBack);
    this.viewScale = gl.getUniformLocation(program, "viewScale");
    this.picking = gl.getUniformLocation(program, "picking");
    this.hoverUniform = gl.getUniformLocation(program, "hovered");
    this.landingUniform = gl.getUniformLocation(program, "landing[0]");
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
    const ratio = width / height;
    const halfHeight = Math.max(4.13, 6.56 / ratio);
    this.scale = [1 / (halfHeight * ratio), 1 / halfHeight];

    for (const marker of [...this.markers, ...this.steam]) {
      const point = subtract(KITCHEN_ANCHORS[marker.dataset.anchor], cameraTarget);
      marker.style.setProperty("--marker-x", `${50 + dot(point, cameraRight) * this.scale[0] * 50}%`);
      marker.style.setProperty("--marker-y", `${height * (.5 - dot(point, cameraUp) * this.scale[1] / 2)}px`);
    }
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

  update(state) {
    this.updateHover(this.hovered);
    const key = JSON.stringify(state);
    if (key === this.stateKey) return;
    this.stateKey = key;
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

  draw(pick = false) {
    if (!this.vertexCount) return;
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, pick ? this.framebuffer : null);
    if (pick) gl.disable(gl.BLEND);
    else gl.enable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(this.picking, Number(pick));
    const highlighted = this.hovered || this.active;
    gl.uniform1f(this.hoverUniform, highlighted === "bowl" ? 0 : KITCHEN_OBJECTS.indexOf(highlighted) + 1);
    gl.uniform1fv(this.landingUniform, this.landingOffset);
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
