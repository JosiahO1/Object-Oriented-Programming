"use strict";

const NOODLE_MIN_MS = 6000;
const NOODLE_MAX_MS = 10000;
const PORK_COOK_MS = 8000;
const ONION_CHOPS = 3;
const TIMER_STEP_MS = 100;
const CHEF_SPEED = 2.85;
const CHEF_RADIUS = .29;
const STATION_REACH = .66;
const MOVEMENT_KEYS = new Set(["w", "a", "s", "d"]);
// Approach points are on the chef's side of the counter.
const STATION_POSITIONS = {
  entrance: [ENTRANCE.x + .36, ENTRANCE.z + .66],
  ...Object.fromEntries(DINING_TABLES.map((table) =>
    [table.id, [table.x, table.z + table.depth / 2 + CHEF_RADIUS + .07]]
  )),
  ...Object.fromEntries(Object.entries(PREP_STATION_X).map(([station, x]) => [station, [x, .23]])),
};

function walkAlong(position, axis, change) {
  const horizontal = axis === "x";
  const lower = (horizontal ? ROOM.left : ROOM.back) + CHEF_RADIUS;
  const upper = (horizontal ? ROOM.right : ROOM.front) - CHEF_RADIUS;
  const previous = position[axis];
  const cross = position[horizontal ? "z" : "x"];
  let next = Math.min(upper, Math.max(lower, previous + change));

  for (const obstacle of FLOOR_OBSTACLES) {
    const crossCenter = horizontal ? obstacle.z : obstacle.x;
    const crossRadius = (horizontal ? obstacle.depth : obstacle.width) / 2 + CHEF_RADIUS;
    if (Math.abs(cross - crossCenter) >= crossRadius) continue;
    const radius = (horizontal ? obstacle.width : obstacle.depth) / 2 + CHEF_RADIUS;
    const near = obstacle[axis] - radius;
    const far = obstacle[axis] + radius;
    if (previous <= near && next > near) next = near;
    if (previous >= far && next < far) next = far;
  }
  return next;
}

class Character {
  constructor(name, outfit) {
    this.name = name;
    this.outfit = outfit;
  }
}

class Player extends Character {
  constructor(name, outfit) {
    super(name, outfit);
    this.order = null;
    this.position = { x: 0, z: -.52 };
    this.facing = [0, -1];
  }

  takeOrder(customer) {
    this.order = customer.giveOrder();
  }

  changeOutfit(outfit) {
    this.outfit = outfit;
  }

  move(x, z, seconds) {
    const distance = Math.hypot(x, z);
    if (!distance) return false;
    // A collision can redirect travel along a counter without turning the chef.
    const facingX = x / distance;
    const facingZ = z / distance;
    if (this.facing[0] !== facingX || this.facing[1] !== facingZ) {
      this.facing = [facingX, facingZ];
    }
    const step = CHEF_SPEED * seconds / distance;
    const nextX = walkAlong(this.position, "x", x * step);
    const nextZ = walkAlong({ x: nextX, z: this.position.z }, "z", z * step);
    if (nextX === this.position.x && nextZ === this.position.z) return false;
    this.position = { x: nextX, z: nextZ };
    return true;
  }
}

class NPC extends Character {
  constructor(name, outfit, order, jacket) {
    super(name, outfit);
    this.order = order;
    this.jacket = jacket;
  }

  giveOrder() {
    return this.order;
  }
}

class RamenOrder {
  constructor(soupBase, meats = [], vegetables = [], toppings = []) {
    this.soupBase = soupBase;
    this.meats = meats;
    this.vegetables = vegetables;
    this.toppings = toppings;
  }
}

class RamenBowl {
  constructor() {
    this.noodles = null;
    this.soupBase = null;
    this.meats = [];
    this.vegetables = [];
    this.toppings = [];
  }
}

function noodleDoneness(elapsed) {
  if (elapsed < NOODLE_MIN_MS) return "Undercooked";
  if (elapsed > NOODLE_MAX_MS) return "Overcooked";
  return "Cooked correctly";
}

function describeDifferences(expected, plated) {
  const extras = [...plated];
  const mistakes = [];

  for (const ingredient of expected) {
    const index = extras.indexOf(ingredient);
    if (index === -1) {
      mistakes.push(`The ${ingredient.toLowerCase()} is missing.`);
    } else {
      extras.splice(index, 1);
    }
  }

  for (const ingredient of extras) {
    mistakes.push(`I didn't order ${ingredient.toLowerCase()}.`);
  }

  return mistakes;
}

function checkBowl(order, bowl) {
  const mistakes = [];

  if (bowl.noodles === null) {
    mistakes.push("The noodles are missing.");
  } else if (bowl.noodles !== "Cooked correctly") {
    mistakes.push(`The noodles are ${bowl.noodles.toLowerCase()}.`);
  }

  if (bowl.soupBase === null) {
    mistakes.push(`The ${order.soupBase.toLowerCase()} broth is missing.`);
  } else if (bowl.soupBase !== order.soupBase) {
    mistakes.push(`I ordered ${order.soupBase.toLowerCase()} broth.`);
  }

  return mistakes.concat(
    describeDifferences(order.meats, bowl.meats),
    describeDifferences(order.vegetables, bowl.vegetables),
    describeDifferences(order.toppings, bowl.toppings)
  );
}

function freshPreparation() {
  return {
    noodleStart: null,
    noodleElapsed: 0,
    noodleResult: null,
    broth: null,
    porkStart: null,
    chops: 0,
  };
}

const player = new Player("Chef", "Kitchen apron");
const misoOrder = new RamenOrder("Miso", ["Pork"], ["Green onion"]);
const guests = [
  new NPC("Mei", "Olive jacket", misoOrder, 0x76864f),
  new NPC("Ren", "Terracotta jacket", misoOrder, 0xb5604c),
];
let round = 1;
let customer = guests[0];
let guestPhase = "outside";
let guestTable = null;
let guestPosition = { x: ENTRANCE.x, z: ENTRANCE.outsideZ };
let carryingBowl = false;

let bowl = new RamenBowl();
let prep = freshPreparation();
let roundComplete = false;
let timerFrame = null;

const byId = (id) => document.getElementById(id);
const display = {
  noodleClock: byId("noodle-clock"),
  porkClock: byId("pork-clock"),
  noodleTime: byId("noodle-time"),
  noodleStatus: byId("noodle-status"),
  porkTime: byId("pork-time"),
  porkStatus: byId("pork-status"),
  feedback: byId("customer-feedback"),
  speech: byId("guest-speech"),
  speechText: byId("guest-speech-text"),
  announcement: byId("guest-announcement"),
  bowl: byId("bowl-contents"),
  interaction: byId("station-interaction"),
};
const controls = {
  mute: byId("mute-sound"),
  entrance: byId("open-doors"),
  noodles: byId("cook-noodles"),
  plateNoodles: byId("plate-noodles"),
  broth: byId("choose-broth"),
  plateBroth: byId("plate-broth"),
  pork: byId("cook-pork"),
  platePork: byId("plate-pork"),
  chop: byId("chop-onion"),
  plateOnion: byId("plate-onion"),
  plateSesame: byId("plate-sesame"),
  pickup: byId("pickup-bowl"),
};
const tableControls = DINING_TABLES.map((table) => byId(table.id));

const audio = new KitchenAudio();
const stationMarkers = document.querySelectorAll(".marker");
const scene = new KitchenScene(
  byId("kitchen-view"),
  stationMarkers,
  (object) => {
    const station = object === "customer" && guestPhase === "seated"
      ? DINING_TABLES[guestTable].id : object;
    if (stationDistance(station) >= STATION_REACH) return null;
    const visibleControls = {
      entrance: controls.entrance,
      noodle: controls.noodles,
      broth: prep.broth ? controls.plateBroth : controls.broth,
      pork: prep.porkStart === null ? controls.pork : controls.platePork,
      onion: prep.chops < ONION_CHOPS ? controls.chop : controls.plateOnion,
      noodleTray: controls.plateNoodles,
      sesame: controls.plateSesame,
      bowl: controls.pickup,
    };
    return visibleControls[station] ?? byId(station);
  }
);

for (const marker of stationMarkers) {
  marker.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (button && scene.controlFor(marker.dataset.anchor) !== button) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, { capture: true });
}

function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

let movementFrame = null;
let previousMovementTime = null;
const heldKeys = new Set();

function stationDistance(station) {
  const approach = STATION_POSITIONS[station];
  if (!approach) return Infinity;
  const [x, z] = approach;
  return Math.hypot(player.position.x - x, player.position.z - z);
}

function nearbyStation() {
  let station = "";
  let closest = STATION_REACH;
  for (const name of Object.keys(STATION_POSITIONS)) {
    const distance = stationDistance(name);
    if (distance < closest && scene.controlFor(name)) {
      station = name;
      closest = distance;
    }
  }
  return station;
}

function updateStationPrompt() {
  for (const marker of stationMarkers) {
    const outOfReach = stationDistance(marker.dataset.anchor) >= STATION_REACH;
    if (marker.classList.contains("is-out-of-reach") === outOfReach) continue;
    marker.classList.toggle("is-out-of-reach", outOfReach);
    for (const button of marker.querySelectorAll("button")) {
      if (outOfReach) button.setAttribute("aria-disabled", "true");
      else button.removeAttribute("aria-disabled");
    }
  }
  if (scene.active && stationDistance(scene.active) >= STATION_REACH) scene.setActive("");
  const station = nearbyStation();
  scene.setNearby(station);
  const control = station && scene.controlFor(station);
  setText(display.interaction, control ? `E · ${control.textContent.trim()}` : "Walk up to a station");
}

function moveChef(time) {
  movementFrame = null;
  if (!heldKeys.size) return;
  const seconds = previousMovementTime === null ? 0 : Math.min((time - previousMovementTime) / 1000, .05);
  previousMovementTime = time;
  const right = Number(heldKeys.has("d")) - Number(heldKeys.has("a"));
  const up = Number(heldKeys.has("w")) - Number(heldKeys.has("s"));
  const x = scene.cameraRight[0] * right + scene.cameraForward[0] * up;
  const z = scene.cameraRight[2] * right + scene.cameraForward[2] * up;
  const previousFacing = player.facing;
  const moved = player.move(x, z, seconds);
  if (moved || player.facing !== previousFacing) {
    scene.moveChef(player.position, player.facing);
  }
  if (moved) updateStationPrompt();
  else scene.stopChef();
  movementFrame = requestAnimationFrame(moveChef);
}

function stopMovement() {
  heldKeys.clear();
  if (movementFrame !== null) cancelAnimationFrame(movementFrame);
  movementFrame = null;
  previousMovementTime = null;
  scene.stopChef();
}

window.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented
    || event.target.closest?.("input, textarea, select, [contenteditable]")) return;
  const key = event.key.toLowerCase();
  if (MOVEMENT_KEYS.has(key)) {
    event.preventDefault();
    heldKeys.add(key);
    if (movementFrame === null) movementFrame = requestAnimationFrame(moveChef);
  } else if (key.startsWith("arrow")) {
    event.preventDefault();
    scene.rotateCamera(
      (Number(key === "arrowright") - Number(key === "arrowleft")) * .11,
      (Number(key === "arrowdown") - Number(key === "arrowup")) * .09
    );
  } else if (key === "e" && !event.repeat) {
    const station = nearbyStation();
    if (station) {
      event.preventDefault();
      scene.controlFor(station)?.click();
    }
  }
});
window.addEventListener("keyup", (event) => {
  heldKeys.delete(event.key.toLowerCase());
  if (!heldKeys.size) stopMovement();
});
window.addEventListener("blur", stopMovement);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopMovement();
});

function showFeedback(message, result = "") {
  setText(display.feedback, message);
  display.feedback.dataset.result = result;
}

let speechFrame = null;
let speechTimeout = null;

function clearSpeech() {
  if (speechFrame !== null) cancelAnimationFrame(speechFrame);
  if (speechTimeout !== null) clearTimeout(speechTimeout);
  speechFrame = null;
  speechTimeout = null;
  display.speech.hidden = true;
  display.speech.classList.remove("is-typing");
  setText(display.announcement, "");
}

function speakOrder(order) {
  clearSpeech();
  const ingredients = [...order.meats, ...order.vegetables, ...order.toppings].map((item) => item.toLowerCase());
  const extras = new Intl.ListFormat("en").format(ingredients);
  const message = `I’d like ${order.soupBase.toLowerCase()} ramen${extras ? ` with ${extras}` : ""}, please.`;
  display.speech.hidden = false;
  setText(display.announcement, `${customer.name} says, ${message}`);
  scene.revealGuestSpeech();
  const hold = () => {
    display.speech.classList.remove("is-typing");
    speechTimeout = setTimeout(clearSpeech, 4300);
  };
  if (scene.reducedMotion.matches) {
    setText(display.speechText, message);
    hold();
    return;
  }

  const letters = Array.from(message);
  const start = document.timeline.currentTime ?? 0;
  display.speech.classList.add("is-typing");
  setText(display.speechText, letters[0]);
  const type = (time) => {
    const count = Math.max(1, Math.floor((time - start) / 32) + 1);
    setText(display.speechText, letters.slice(0, count).join(""));
    if (count < letters.length) speechFrame = requestAnimationFrame(type);
    else {
      speechFrame = null;
      hold();
    }
  };
  speechFrame = requestAnimationFrame(type);
}

function walkGuest(route, arrived) {
  let nextPoint = 0;
  let lastTime = null;
  const step = (time) => {
    let distance = lastTime === null ? 0 : Math.min((time - lastTime) / 1000, .05) * 2.15;
    let facing = scene.guestFacing;
    lastTime = time;
    while (nextPoint < route.length) {
      const [x, z] = route[nextPoint];
      const dx = x - guestPosition.x, dz = z - guestPosition.z;
      const remaining = Math.hypot(dx, dz);
      if (remaining) facing = [dx / remaining, dz / remaining];
      if (remaining > distance) {
        guestPosition = { x: guestPosition.x + facing[0] * distance, z: guestPosition.z + facing[1] * distance };
        break;
      }
      guestPosition = { x, z };
      distance -= remaining;
      nextPoint++;
    }
    scene.moveGuest(guestPosition, facing, nextPoint < route.length);
    if (nextPoint < route.length) requestAnimationFrame(step);
    else arrived();
  };
  requestAnimationFrame(step);
}

function admitGuest() {
  guestPhase = "entering";
  scene.swingDoor(true);
  showFeedback(`${customer.name} is coming in.`);
  render();
  walkGuest([[ENTRANCE.x, ENTRANCE.lobbyZ]], () => {
    guestPhase = "waiting";
    scene.swingDoor(false);
    showFeedback(`Choose a seat for ${customer.name}.`);
    render();
  });
}

function seatGuest(index) {
  guestPhase = "seating";
  guestTable = index;
  const table = DINING_TABLES[index];
  showFeedback(`${customer.name} is walking to the table.`);
  render();
  walkGuest([[ENTRANCE.x, table.z], [guestSeatX(table), table.z]], () => {
    guestPhase = "seated";
    scene.moveGuest(guestPosition, [-table.guestSide, 0]);
    showFeedback(`Take ${customer.name}’s order at the table.`);
    render();
  });
}

function admitNextGuest() {
  clearSpeech();
  const table = DINING_TABLES[guestTable];
  guestPhase = "leaving";
  scene.swingDoor(true);
  showFeedback(`${customer.name} is heading out.`);
  render();
  walkGuest([[ENTRANCE.x, table.z], [ENTRANCE.x, ENTRANCE.outsideZ]], () => {
    round++;
    customer = guests[(round - 1) % guests.length];
    guestTable = null;
    roundComplete = false;
    player.order = null;
    prep = freshPreparation();
    bowl = new RamenBowl();
    byId("ticket").hidden = true;
    setText(byId("customer-name"), customer.name);
    admitGuest();
  });
}

function formatTimer(milliseconds) {
  const displayedTime = Math.floor(milliseconds / TIMER_STEP_MS) * TIMER_STEP_MS;
  return `${(displayedTime / 1000).toFixed(1)} s`;
}

function porkElapsed(now) {
  return prep.porkStart === null ? 0 : Math.min(now - prep.porkStart, PORK_COOK_MS);
}

function updateTimers(now = performance.now()) {
  const cookingNoodles = prep.noodleStart !== null;
  display.noodleClock.hidden = !player.order || roundComplete || bowl.noodles !== null;
  display.porkClock.hidden = !player.order || roundComplete || bowl.meats.length > 0;
  const noodleElapsed = cookingNoodles ? now - prep.noodleStart : prep.noodleElapsed;
  const pastNoodleLimit = noodleElapsed > NOODLE_MAX_MS;
  const noodleTime = formatTimer(noodleElapsed);
  const displayNoodleTime = pastNoodleLimit && noodleElapsed < NOODLE_MAX_MS + TIMER_STEP_MS
    ? `>${noodleTime}`
    : noodleTime;
  setText(display.noodleTime, displayNoodleTime);

  let noodleStatus = prep.noodleResult ?? "";
  if (cookingNoodles) {
    noodleStatus = "Cooking";
    if (noodleElapsed >= NOODLE_MIN_MS) noodleStatus = "Ready to lift";
    if (pastNoodleLimit) noodleStatus = "Overcooking";
  }
  setText(display.noodleStatus, noodleStatus);

  const porkTime = porkElapsed(now);
  const porkReady = porkTime >= PORK_COOK_MS;
  setText(display.porkTime, formatTimer(porkTime));
  setText(display.porkStatus, porkReady ? "Ready" : prep.porkStart === null ? "" : "Cooking");
  controls.platePork.disabled = !player.order || roundComplete || carryingBowl || !porkReady || bowl.meats.length > 0;

  scene.update({
    noodleCooking: cookingNoodles,
    noodleResult: prep.noodleResult,
    noodlesPlated: bowl.noodles !== null,
    brothSelected: prep.broth !== null,
    brothPlated: bowl.soupBase !== null,
    pork: bowl.meats.length ? "plated" : porkReady ? "ready" : prep.porkStart === null ? "raw" : "cooking",
    chops: prep.chops,
    onionPlated: bowl.vegetables.length > 0,
    sesamePlated: bowl.toppings.length > 0,
    served: roundComplete,
    carrying: carryingBowl,
    guestTable,
    guestSeated: guestPhase === "seated",
    guestJacket: customer.jacket,
  });
  updateStationPrompt();

  const cookingPork = prep.porkStart !== null && !porkReady;
  if (timerFrame === null && !roundComplete && (cookingNoodles || cookingPork)) {
    timerFrame = requestAnimationFrame(() => {
      timerFrame = null;
      updateTimers();
    });
  }
}

function addDetail(container, label, value) {
  const term = document.createElement("dt");
  const detail = document.createElement("dd");
  const row = document.createElement("div");
  row.className = "ticket-row";
  term.textContent = label;
  detail.textContent = value;
  row.append(term, detail);
  container.append(row);
}

function showOrder(order) {
  setText(byId("ticket-title"), `${order.soupBase} ramen`);
  const details = byId("ticket-details");
  details.replaceChildren();
  addDetail(details, "Broth", order.soupBase);
  addDetail(details, "Meat", order.meats.join(", ") || "None");
  addDetail(details, "Vegetables", order.vegetables.join(", ") || "None");
  addDetail(details, "Toppings", order.toppings.join(", ") || "None");
  byId("ticket").hidden = false;
}

function renderBowl() {
  const ingredients = [
    ["Noodles", bowl.noodles],
    ["Broth", bowl.soupBase],
    ["Meat", bowl.meats.join(", ")],
    ["Vegetables", bowl.vegetables.join(", ")],
    ["Toppings", bowl.toppings.join(", ")],
  ];

  display.bowl.replaceChildren();
  for (const [label, value] of ingredients) {
    const row = document.createElement("li");
    const ingredient = document.createElement("strong");
    row.dataset.plated = Boolean(value);
    row.append(label, ingredient);
    ingredient.textContent = value || "—";
    display.bowl.append(row);
  }
}

function render() {
  const hasOrder = player.order !== null;
  const active = hasOrder && !roundComplete && !carryingBowl;
  const cookingNoodles = prep.noodleStart !== null;
  const noodlesPlated = bowl.noodles !== null;
  const onionReady = prep.chops >= ONION_CHOPS;

  controls.entrance.disabled = guestPhase !== "outside" && !(roundComplete && guestPhase === "seated");
  setText(controls.entrance, roundComplete && guestPhase === "seated" ? "Next guest"
    : guestPhase === "outside" ? "Open doors" : "Entrance");
  for (const [index, button] of tableControls.entries()) {
    const assigned = guestTable === index;
    const canSeat = guestPhase === "waiting";
    const canTakeOrder = assigned && guestPhase === "seated" && !hasOrder;
    const canServe = assigned && guestPhase === "seated" && carryingBowl;
    button.hidden = !assigned && !canSeat;
    button.disabled = !(canSeat || canTakeOrder || canServe);
    setText(button, canSeat ? `Seat ${customer.name}` : canTakeOrder ? `Take ${customer.name}’s order`
      : canServe ? `Serve ${customer.name}` : `${customer.name}’s table`);
  }
  controls.noodles.disabled = !active || noodlesPlated;
  let noodleAction = "Start noodles";
  if (cookingNoodles) noodleAction = "Lift noodles";
  else if (noodlesPlated) noodleAction = "Noodles added";
  else if (prep.noodleResult) noodleAction = "New batch";
  setText(controls.noodles, noodleAction);
  controls.plateNoodles.disabled = !active || prep.noodleResult === null || noodlesPlated;
  controls.plateNoodles.hidden = prep.noodleResult === null || noodlesPlated;
  controls.broth.disabled = !active || prep.broth !== null;
  controls.broth.hidden = prep.broth !== null;
  controls.plateBroth.disabled = !active || prep.broth === null || bowl.soupBase !== null;
  controls.plateBroth.hidden = prep.broth === null;
  controls.pork.disabled = !active || prep.porkStart !== null;
  controls.pork.hidden = prep.porkStart !== null;
  controls.platePork.hidden = prep.porkStart === null;
  controls.chop.disabled = !active || onionReady;
  controls.chop.hidden = onionReady;
  controls.plateOnion.disabled = !active || !onionReady || bowl.vegetables.length > 0;
  controls.plateOnion.hidden = !onionReady;
  controls.plateSesame.disabled = !active || bowl.toppings.length > 0;
  controls.pickup.disabled = !active;
  controls.pickup.hidden = roundComplete;
  setText(controls.pickup, carryingBowl ? "Carrying bowl" : "Pick up bowl");

  setText(controls.plateBroth, bowl.soupBase ? "Broth plated" : "Add broth");
  setText(controls.platePork, bowl.meats.length ? "Pork plated" : "Add pork");
  setText(controls.plateOnion, bowl.vegetables.length ? "Onion plated" : "Add onion");
  setText(byId("round-status"), `Round ${round}${roundComplete ? " complete" : ""}`);
  setText(byId("chop-count"), `${prep.chops} / ${ONION_CHOPS}`);
  updateTimers();
  renderBowl();
}

controls.mute.addEventListener("click", () => {
  audio.setMuted(!audio.muted);
  controls.mute.setAttribute("aria-pressed", String(audio.muted));
  setText(byId("sound-icon"), audio.muted ? "🔇" : "🔊");
  setText(byId("sound-label"), audio.muted ? "Muted" : "Sound on");
});

controls.entrance.addEventListener("click", () => {
  if (roundComplete) admitNextGuest();
  else admitGuest();
});

tableControls.forEach((button, index) => {
  button.addEventListener("click", () => {
    if (guestPhase === "waiting") seatGuest(index);
    else if (carryingBowl) serveGuest();
    else takeGuestOrder();
  });
});

function takeGuestOrder() {
  player.takeOrder(customer);
  const order = player.order;
  showOrder(order);
  showFeedback("Prepare the ramen and bring it to the table.");
  render();
  speakOrder(order);
}

controls.noodles.addEventListener("click", () => {
  const now = performance.now();
  if (prep.noodleStart === null) {
    prep.noodleStart = now;
    prep.noodleResult = null;
    audio.play("boil");
  } else {
    prep.noodleElapsed = now - prep.noodleStart;
    prep.noodleResult = noodleDoneness(prep.noodleElapsed);
    prep.noodleStart = null;
  }
  render();
});

controls.plateNoodles.addEventListener("click", () => {
  bowl.noodles = prep.noodleResult;
  scene.land("noodles");
  audio.play("plate");
  render();
});

controls.broth.addEventListener("click", () => {
  prep.broth = "Miso";
  render();
});

controls.plateBroth.addEventListener("click", () => {
  bowl.soupBase = prep.broth;
  scene.land("broth");
  audio.play("plate");
  render();
});

controls.pork.addEventListener("click", () => {
  prep.porkStart = performance.now();
  audio.play("sizzle");
  render();
});

controls.platePork.addEventListener("click", () => {
  if (porkElapsed(performance.now()) < PORK_COOK_MS) return;
  bowl.meats.push("Pork");
  scene.land("pork");
  audio.play("plate");
  render();
});

controls.chop.addEventListener("click", () => {
  prep.chops += 1;
  audio.play("chop");
  render();
});

controls.plateOnion.addEventListener("click", () => {
  bowl.vegetables.push("Green onion");
  scene.land("onion");
  audio.play("plate");
  render();
});

controls.plateSesame.addEventListener("click", () => {
  bowl.toppings.push("Sesame");
  scene.land("sesame");
  audio.play("plate");
  render();
});

controls.pickup.addEventListener("click", () => {
  carryingBowl = true;
  showFeedback(`Carry the bowl to ${customer.name}’s table.`);
  render();
});

function serveGuest() {
  const mistakes = checkBowl(player.order, bowl);
  carryingBowl = false;
  scene.finishLanding();

  if (mistakes.length > 0) {
    showFeedback(`${mistakes.join(" ")} Please try the same order again.`, "retry");
    audio.play("reject");
    bowl = new RamenBowl();
    prep = freshPreparation();
  } else {
    showFeedback(`Perfect! That's exactly what I ordered. Round ${round} complete.`, "accepted");
    audio.play("accept");
    roundComplete = true;
  }

  if (timerFrame !== null) {
    cancelAnimationFrame(timerFrame);
    timerFrame = null;
  }

  render();
  display.feedback.focus();
}

setText(byId("customer-name"), customer.name);
display.feedback.tabIndex = -1;
showFeedback(`${customer.name} is waiting at the entrance.`);
scene.moveChef(player.position, player.facing);
render();
