"use strict";

const NOODLE_MIN_MS = 6000;
const NOODLE_MAX_MS = 10000;
const PORK_COOK_MS = 8000;
const ONION_CHOPS = 3;
const TIMER_STEP_MS = 100;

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
  }

  takeOrder(customer) {
    this.order = customer.giveOrder();
  }

  changeOutfit(outfit) {
    this.outfit = outfit;
  }
}

class NPC extends Character {
  constructor(name, outfit, order) {
    super(name, outfit);
    this.order = order;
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
const customer = new NPC(
  "Mei",
  "Olive jacket",
  new RamenOrder("Miso", ["Pork"], ["Green onion"])
);

let bowl = new RamenBowl();
let prep = freshPreparation();
let roundComplete = false;
let timerFrame = null;

const byId = (id) => document.getElementById(id);
const display = {
  noodleTime: byId("noodle-time"),
  noodleStatus: byId("noodle-status"),
  porkTime: byId("pork-time"),
  porkStatus: byId("pork-status"),
  feedback: byId("customer-feedback"),
  bowl: byId("bowl-contents"),
};
const controls = {
  mute: byId("mute-sound"),
  order: byId("take-order"),
  noodles: byId("cook-noodles"),
  plateNoodles: byId("plate-noodles"),
  broth: byId("choose-broth"),
  plateBroth: byId("plate-broth"),
  pork: byId("cook-pork"),
  platePork: byId("plate-pork"),
  chop: byId("chop-onion"),
  plateOnion: byId("plate-onion"),
  plateSesame: byId("plate-sesame"),
  serve: byId("serve-bowl"),
};

const audio = new KitchenAudio();
const scene = new KitchenScene(
  byId("kitchen-view"),
  document.querySelectorAll(".marker"),
  (object) => {
    const visibleControls = {
      customer: controls.order,
      noodle: controls.noodles,
      broth: prep.broth ? controls.plateBroth : controls.broth,
      pork: prep.porkStart === null ? controls.pork : controls.platePork,
      onion: prep.chops < ONION_CHOPS ? controls.chop : controls.plateOnion,
      noodleTray: controls.plateNoodles,
      sesame: controls.plateSesame,
      bowl: controls.serve,
    };
    return visibleControls[object];
  }
);

function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

function showFeedback(message, result = "") {
  setText(display.feedback, message);
  display.feedback.dataset.result = result;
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
  controls.platePork.disabled = !player.order || roundComplete || !porkReady || bowl.meats.length > 0;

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
  });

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
  const active = hasOrder && !roundComplete;
  const cookingNoodles = prep.noodleStart !== null;
  const noodlesPlated = bowl.noodles !== null;
  const onionReady = prep.chops >= ONION_CHOPS;

  controls.order.hidden = hasOrder;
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
  controls.serve.disabled = !active;
  controls.serve.hidden = roundComplete;

  setText(controls.plateBroth, bowl.soupBase ? "Broth plated" : "Add broth");
  setText(controls.platePork, bowl.meats.length ? "Pork plated" : "Add pork");
  setText(controls.plateOnion, bowl.vegetables.length ? "Onion plated" : "Add onion");
  setText(byId("round-status"), roundComplete ? "Round 1 complete" : "Round 1");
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

controls.order.addEventListener("click", () => {
  player.takeOrder(customer);
  const order = player.order;
  showOrder(order);
  showFeedback(`I'd like the ${order.soupBase.toLowerCase()} ramen, please.`);
  render();
  controls.noodles.focus({ preventScroll: true });
});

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

controls.serve.addEventListener("click", () => {
  const mistakes = checkBowl(player.order, bowl);
  scene.finishLanding();

  if (mistakes.length > 0) {
    showFeedback(`${mistakes.join(" ")} Please try the same order again.`, "retry");
    audio.play("reject");
    bowl = new RamenBowl();
    prep = freshPreparation();
  } else {
    showFeedback("Perfect! That's exactly what I ordered. Round 1 complete.", "accepted");
    audio.play("accept");
    roundComplete = true;
  }

  if (timerFrame !== null) {
    cancelAnimationFrame(timerFrame);
    timerFrame = null;
  }

  render();
  display.feedback.focus();
});

setText(byId("customer-name"), customer.name);
display.feedback.tabIndex = -1;
showFeedback("Hi! I'm ready to order.");
render();
