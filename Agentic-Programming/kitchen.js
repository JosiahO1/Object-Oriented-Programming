"use strict";

const KITCHEN_OBJECTS = [
  "customer", "noodle", "broth", "pork", "onion", "noodleTray", "sesame", "bowl",
];

const KITCHEN_ANCHORS = {
  customer: [0.85, 3.43, -2.78],
  noodle: [-3.65, 1.35, 1.77],
  broth: [-1.23, 1.35, 1.77],
  pork: [1.15, 1.35, 1.77],
  onion: [3.57, 1.35, 1.77],
  noodleTray: [-2.71, 1.27, 3.42],
  sesame: [3.42, 1.27, 3.42],
  bowl: [0.57, 1.27, 3.42],
};

const subtract = (a, b) => a.map((value, index) => value - b[index]);
const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
const cross = ([ax, ay, az], [bx, by, bz]) => [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
const unit = (vector) => {
  const length = Math.hypot(...vector);
  return length === 0 ? vector : vector.map((value) => value / length);
};

const cameraTarget = [-0.08, 1.37, -0.14];
const cameraBack = unit([0.34, 0.65, 0.93]);
const cameraRight = unit(cross([0, 1, 0], cameraBack));
const cameraUp = cross(cameraBack, cameraRight);
const keyLight = unit([-0.5, 1, 0.55]);

class KitchenMesh {
  constructor() {
    this.vertices = [];
  }

  surface(points, paint, object = "") {
    const normal = unit(cross(subtract(points[1], points[0]), subtract(points[2], points[0])));
    const light = .63 + .37 * Math.max(0, dot(normal, keyLight));
    const color = [16, 8, 0].map((shift) => ((paint >> shift) & 255) * light / 255);
    const id = KITCHEN_OBJECTS.indexOf(object) + 1;

    for (let index = 1; index < points.length - 1; index++) {
      for (const point of [points[0], points[index], points[index + 1]]) {
        this.vertices.push(...point, ...color, id);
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
}

function buildRoom(mesh) {
  const box = mesh.box.bind(mesh);
  const cylinder = mesh.cylinder.bind(mesh);
  box(0, -.22, -.27, 11.8, .44, 9.05, 0x482e28);
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 12; col++) {
      const paint = (row + col) % 2 === 0 ? 0xe1b083 : 0xa66f58;
      box((col - 5.5) * .97, .008, row - 4.25, .95, .024, .98, paint);
    }
  }

  box(0, 1.86, -4.62, 11.75, 3.76, .25, 0xdba57b);
  box(0, .62, -4.47, 11.59, 1.25, .11, 0x804037);
  box(0, 1.28, -4.41, 11.69, .12, .12, 0xd38659);
  box(0, 3.69, -4.43, 11.77, .21, .24, 0x643329);
  box(-5.75, 1.57, -3.06, .24, 3.15, 2.96, 0xb56d56);
  box(-5.60, .57, -3.04, .08, 1.14, 2.94, 0x79382f);
  for (const x of [-5.64, -2.12, 2.70, 5.72]) {
    box(x, 1.88, -4.39, .16, 3.57, .16, 0x793c31);
  }

  // Shelves and dishes behind the customer.
  for (const y of [1.76, 2.54]) {
    box(-3.84, y, -4.12, 2.63, .13, .58, 0x804637);
    for (let index = 0; index < 4; index++) {
      const x = -4.79 + index * .62;
      const color = [0xe9bd91, 0xb75746, 0xe5c9a0, 0x749278][index];
      cylinder(x, y + .17, -4.05, .19, .20, color, "", 16);
      cylinder(x, y + .29, -4.05, .2, .04, 0xecd0a2, "", 16);
    }
  }
  box(4.19, 2.26, -4.42, 2.17, 1.47, .10, 0x783a30);
  for (let index = 0; index < 3; index++) {
    const x = 3.55 + index * .64;
    box(x, 2.28, -4.35, .48, 1.20, .05, 0xf0c38e);
    for (const offset of [.30, 0, -.29]) {
      box(x, 2.26 + offset, -4.31, .26, .039, .025, 0xa95c4a);
    }
  }

  // Hanging cloth and lanterns use the same world depth as the walls.
  box(.16, 3.22, -4.32, 3.91, .07, .10, 0x5d352a);
  for (let index = 0; index < 4; index++) {
    const x = -1.29 + index * .96;
    box(x, 2.81, -4.31, .9, .75, .08, 0xa7493d);
    box(x, 2.46, -4.25, .9, .07, .035, 0xe5a677);
  }
  for (const x of [-2.78, 3.22]) {
    cylinder(x, 3.49, -3.85, .037, .37, 0x56352b);
    mesh.ellipsoid(x, 3.21, -3.85, .25, .29, .25, 0xfec580);
    for (const y of [3.02, 3.39]) cylinder(x, y, -3.85, .19, .05, 0xb4674d, "", 16);
  }

  // Customer counter and the kitchen island.
  box(.45, .54, -1.92, 6.9, 1.01, .99, 0x9e5041);
  box(.45, 1.10, -1.92, 7.12, .20, 1.19, 0xe7aa77);
  box(.45, .76, -1.40, 6.68, .06, .06, 0xc77a57);
  box(0, .55, 2.13, 9.97, 1.01, 2.88, 0x9c493b);
  box(0, .16, 2.17, 10.14, .17, 2.90, 0x63362b);
  box(0, 1.09, 2.12, 10.24, .26, 3.14, 0xe4a778);
  box(0, 1.225, 2.12, 10.20, .02, 3.10, 0xf0bc8b);
  for (let index = 0; index < 5; index++) {
    const x = (index - 2) * 1.92;
    box(x, .62, 3.58, 1.72, .49, .07, 0xb96148);
    box(x, .81, 3.63, .36, .053, .047, 0xe7a777);
  }
  for (const x of [-4.92, 4.92]) box(x, .56, 3.60, .10, .74, .07, 0x713729);
  for (const x of [-4.26, 4.56]) {
    cylinder(x, .44, -1.95, .39, .16, 0xb3634d);
    cylinder(x, .22, -1.95, .12, .39, 0x6b3d32);
    cylinder(x, .06, -1.95, .34, .09, 0x8b5446);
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
    for (let step = 0; step < 8; step++) {
      const vertex = (index) => [
        x + (index - 4) * .08 * scale,
        y + Math.cos(index * 1.6 + row) * .025 * scale,
        z + ((row - 2) * .094 + Math.sin(index * 1.7 + row) * .038) * scale,
      ];
      mesh.rod(vertex(step), vertex(step + 1), .031 * scale, color, id);
    }
  }
}

function addPork(mesh, x, y, z, id, scale, cooked) {
  for (const side of [-1, 1]) {
    mesh.cylinder(x + side * .19 * scale, y, z + side * .13 * scale, .20 * scale, .09 * scale,
      cooked ? 0x995939 : 0xb95e59, id, 16, .68);
    mesh.cylinder(x + side * .19 * scale, y + .047 * scale, z + side * .13 * scale, .156 * scale, .014 * scale,
      cooked ? 0xd49063 : 0xe99985, id, 16, .66);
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
    mesh.cylinder(pieceX, y, pieceZ, .055 * scale, .059 * scale,
      index % 2 ? 0x88ac4e : 0x47794b, id, 9, .78);
    mesh.cylinder(pieceX, y + .03 * scale, pieceZ, .022 * scale, .01 * scale, 0xc8ca79, id, 9, .78);
  }
}

function buildStations(mesh, state) {
  const stove = (x, id) => {
    mesh.box(x, 1.30, 1.23, 1.85, .14, 1.08, 0x67413a, id);
    mesh.box(x, 1.38, 1.20, 1.67, .08, .90, 0x82746b, id);
    mesh.box(x, 1.32, 1.78, .25, .065, .06, 0xce7960, id);
  };

  stove(-3.65, "noodle");
  mesh.cylinder(-3.65, 1.44, 1.20, .61, .10, state.noodleCooking ? 0xdd6641 : 0x4d403a, "noodle");
  mesh.lathe(-3.65, 1.20, [[.47, 1.47], [.52, 1.55], [.55, 2.00], [.59, 2.02],
    [.59, 2.08], [.52, 2.08], [.49, 1.59], [0, 1.59]], 0x69938d, "noodle");
  mesh.cylinder(-3.65, 1.924, 1.20, .51, .036, 0x759f97, "noodle");
  mesh.box(-4.26, 1.93, 1.20, .34, .09, .23, 0x543b34, "noodle");
  mesh.box(-3.04, 1.93, 1.20, .34, .09, .23, 0x543b34, "noodle");
  if (state.noodleCooking) addNoodles(mesh, -3.65, 1.978, 1.20, "noodle", .95);

  stove(-1.23, "broth");
  mesh.lathe(-1.23, 1.20, [[.41, 1.44], [.52, 1.55], [.50, 1.89], [.54, 1.96],
    [.47, 1.985], [.43, 1.60], [0, 1.60]], 0xae5446, "broth");
  mesh.cylinder(-1.23, 1.91, 1.20, .455, .036, state.brothSelected ? 0xe8ad59 : 0xbd884f, "broth");
  mesh.rod([-1.30, 1.96, 1.26], [-.845, 2.29, .90], .046, 0xe1c7a2, "broth");
  mesh.ellipsoid(-1.32, 1.954, 1.27, .13, .062, .10, 0xe1c7a2, "broth");

  stove(1.15, "pork");
  mesh.box(1.15, 1.49, 1.19, 1.47, .16, .83, 0x503c37, "pork");
  for (let index = 0; index < 6; index++) {
    mesh.box(1.15, 1.59, .87 + index * .123, 1.39, .047, .065,
      state.pork === "cooking" ? 0xba7158 : 0x998374, "pork");
  }
  const porkReady = state.pork === "ready" || state.pork === "plated";
  if (state.pork !== "plated") addPork(mesh, 1.15, 1.68, 1.17, "pork", 1.12, porkReady);

  mesh.box(3.57, 1.31, 1.21, 1.75, .145, 1.03, 0x9b6144, "onion");
  mesh.box(3.57, 1.391, 1.21, 1.58, .03, .89, 0xe3aa69, "onion");
  if (!state.onionPlated) addOnion(mesh, 3.48, 1.45, 1.33, "onion", state.chops);
  mesh.box(3.71, 1.47, .93, .48, .10, .085, 0xd2c9b5, "onion");
  mesh.box(4.07, 1.47, .93, .25, .087, .078, 0x58382d, "onion");

  mesh.box(-2.71, 1.275, 2.77, 1.43, .075, .79, 0xb06b55, "noodleTray");
  mesh.box(-2.71, 1.319, 2.77, 1.26, .018, .64, 0xd4a788, "noodleTray");
  if (state.noodleResult && !state.noodlesPlated) {
    const noodleColor = state.noodleResult === "Overcooked" ? 0xd59c54 : 0xffd16f;
    addNoodles(mesh, -2.71, 1.37, 2.77, "noodleTray", 1.08, noodleColor);
  }

  mesh.cylinder(3.42, 1.48, 2.77, .235, .48, 0xd4a469, "sesame", 16);
  mesh.cylinder(3.42, 1.53, 2.77, .244, .16, 0xf0d7a6, "sesame", 16);
  mesh.cylinder(3.42, 1.75, 2.77, .244, .10, 0x8a5441, "sesame", 16);
}

function buildBowl(mesh, state) {
  const x = state.served ? .85 : .57, z = state.served ? -1.92 : 2.74;
  const y = state.served ? 1.205 : 1.235;
  const id = "bowl";
  if (!state.served) {
    mesh.box(x, y + .025, z, 1.78, .055, 1.13, 0x754538, id);
    mesh.box(x, y + .059, z, 1.62, .020, 1.02, 0xa5664a, id);
  }
  mesh.lathe(x, z, [[0, y + .07], [.33, y + .07], [.48, y + .17], [.64, y + .38],
    [.62, y + .43], [.53, y + .41], [.40, y + .19], [0, y + .15]], 0xbd6351, id);
  mesh.lathe(x, z, [[.635, y + .376], [.643, y + .410], [.616, y + .443],
    [.531, y + .418], [.527, y + .395]], 0xffd6a2, id);
  mesh.lathe(x, z, [[.531, y + .418], [.465, y + .285], [.399, y + .197], [0, y + .157]], 0xf4c797, id);
  if (state.brothPlated) mesh.cylinder(x, y + .295, z, .473, .017, 0xdea050, id);
  if (state.noodlesPlated) addNoodles(mesh, x - .046, y + .333, z + .04, id, .88);
  if (state.pork === "plated") addPork(mesh, x + .131, y + .371, z - .093, id, .72, true);
  if (state.onionPlated) addOnion(mesh, x - .21, y + .379, z - .105, id, 3, .56);
  if (state.sesamePlated) {
    for (let index = 0; index < 9; index++) {
      mesh.ellipsoid(x + Math.cos(index * 2.4) * .332, y + .365, z + Math.sin(index * 2.4) * .33,
        .021, .015, .014, 0xffe5ae, id);
    }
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
    this.stateKey = "";
    this.pixel = new Uint8Array(4);
    this.gl = canvas.getContext("webgl", { alpha: true, antialias: true });
    if (this.gl) {
      this.setupGraphics();
      canvas.addEventListener("pointermove", (event) => this.updateHover(this.objectAt(event)));
      canvas.addEventListener("pointerleave", () => this.updateHover(""));
      canvas.addEventListener("click", (event) => this.controlFor(this.objectAt(event))?.click());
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
      uniform vec3 target;
      uniform vec3 right;
      uniform vec3 up;
      uniform vec3 back;
      uniform vec2 viewScale;
      varying vec3 color;
      varying float pick;
      void main() {
        vec3 point = position - target;
        gl_Position = vec4(dot(point, right) * viewScale.x, dot(point, up) * viewScale.y,
                           -dot(point, back) / 20.0, 1.0);
        color = paint;
        pick = objectId;
      }`);
    const fragment = compileShader(gl, gl.FRAGMENT_SHADER, `
      precision mediump float;
      uniform bool picking;
      uniform float hovered;
      varying vec3 color;
      varying float pick;
      void main() {
        if (picking) {
          gl_FragColor = vec4(pick / 255.0, 0.0, 0.0, 1.0);
        } else {
          vec3 highlight = hovered > 0.0 && abs(pick - hovered) < 0.5
            ? vec3(0.07, 0.05, 0.025) : vec3(0.0);
          gl_FragColor = vec4(color + highlight, 1.0);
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
    for (const [name, size, offset] of [["position", 3, 0], ["paint", 3, 12], ["objectId", 1, 24]]) {
      const attribute = gl.getAttribLocation(program, name);
      gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, 28, offset);
      gl.enableVertexAttribArray(attribute);
    }
    gl.uniform3fv(gl.getUniformLocation(program, "target"), cameraTarget);
    gl.uniform3fv(gl.getUniformLocation(program, "right"), cameraRight);
    gl.uniform3fv(gl.getUniformLocation(program, "up"), cameraUp);
    gl.uniform3fv(gl.getUniformLocation(program, "back"), cameraBack);
    this.viewScale = gl.getUniformLocation(program, "viewScale");
    this.picking = gl.getUniformLocation(program, "picking");
    this.hoverUniform = gl.getUniformLocation(program, "hovered");
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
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
    const halfHeight = Math.max(5.34, 7.42 / ratio);
    this.scale = [1 / (halfHeight * ratio), 1 / halfHeight];

    for (const marker of this.markers) {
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
    if (!this.gl) return;
    const vertices = buildKitchen(state);
    const gl = this.gl;
    this.vertexCount = vertices.length / 7;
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
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(this.picking, Number(pick));
    gl.uniform1f(this.hoverUniform, KITCHEN_OBJECTS.indexOf(this.hovered) + 1);
    gl.drawArrays(gl.TRIANGLES, 0, this.vertexCount);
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
