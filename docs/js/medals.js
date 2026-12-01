// Achievements, and the random designs of the medals they give. Nothing here touches the
// page or storage, so it can all be tested in Node.
import { METERS_PER_STEP, addDays, commas, fullDay, parseDay, plural } from "./views.js";

const MARATHON_STEPS = Math.ceil(42_195 / METERS_PER_STEP);

// Each achievement's id is what its medal's design is saved under, so keep ids stable.
// kind says what is counted: the best single day, the longest run of days at the goal,
// all the steps ever logged, or how many days have steps.
const GROUPS = [
  {
    title: "Big days",
    list: [
      { id: "day-5k", kind: "day", target: 5_000, name: "Warmed up", text: "Walk 5,000 steps in a day" },
      { id: "day-10k", kind: "day", target: 10_000, name: "Ten thousand", text: "Walk 10,000 steps in a day" },
      { id: "day-20k", kind: "day", target: 20_000, name: "Long haul", text: "Walk 20,000 steps in a day" },
      { id: "day-30k", kind: "day", target: 30_000, name: "Trailblazer", text: "Walk 30,000 steps in a day" },
      { id: "day-marathon", kind: "day", target: MARATHON_STEPS, name: "Marathon day", text: `Walk a marathon in a day, about ${commas(MARATHON_STEPS)} steps` },
    ],
  },
  {
    title: "Goal streaks",
    list: [
      { id: "goal-1", kind: "streak", target: 1, name: "Flag planted", text: "Reach your daily goal" },
      { id: "goal-3", kind: "streak", target: 3, name: "Hat trick", text: "Reach your goal 3 days in a row" },
      { id: "goal-7", kind: "streak", target: 7, name: "Full week", text: "Reach your goal 7 days in a row" },
      { id: "goal-30", kind: "streak", target: 30, name: "Month strong", text: "Reach your goal 30 days in a row" },
      { id: "goal-100", kind: "streak", target: 100, name: "Unstoppable", text: "Reach your goal 100 days in a row" },
    ],
  },
  {
    title: "All-time steps",
    list: [
      { id: "total-100k", kind: "total", target: 100_000, name: "100K club", text: "Walk 100,000 steps in all" },
      { id: "total-500k", kind: "total", target: 500_000, name: "Half a million", text: "Walk 500,000 steps in all" },
      { id: "total-1m", kind: "total", target: 1_000_000, name: "Millionaire", text: "Walk 1,000,000 steps in all" },
      { id: "total-5m", kind: "total", target: 5_000_000, name: "Five million", text: "Walk 5,000,000 steps in all" },
    ],
  },
  {
    title: "Days logged",
    list: [
      { id: "days-1", kind: "days", target: 1, name: "First steps", text: "Log your steps on any day" },
      { id: "days-10", kind: "days", target: 10, name: "Getting going", text: "Log steps on 10 days" },
      { id: "days-50", kind: "days", target: 50, name: "Regular", text: "Log steps on 50 days" },
      { id: "days-100", kind: "days", target: 100, name: "Centurion", text: "Log steps on 100 days" },
      { id: "days-365", kind: "days", target: 365, name: "Year of steps", text: "Log steps on 365 days" },
    ],
  },
];

export const achievements = GROUPS.flatMap((g) => g.list);

export const achievementById = (id) => achievements.find((a) => a.id === id);

// progress works out, for every achievement, how far the logged steps have got and the
// day it was first reached. It follows the steps as they are now, so a medal comes and
// goes with the steps that earned it. Its design is kept either way.
export function progress(steps, goal) {
  const days = Object.keys(steps).sort();
  const firstDay = {};
  const reach = (id, day) => { firstDay[id] ??= day; };

  let best = 0;
  let total = 0;
  let streak = 0;
  let longest = 0;
  let lastGoalDay = null;
  days.forEach((day, i) => {
    const n = steps[day];
    best = Math.max(best, n);
    total += n;
    if (n >= goal) {
      const yesterday = addDays(parseDay(day), -1);
      streak = lastGoalDay && lastGoalDay.getTime() === yesterday.getTime() ? streak + 1 : 1;
      lastGoalDay = parseDay(day);
      longest = Math.max(longest, streak);
    }
    const today = { day: n, streak: n >= goal ? streak : 0, total, days: i + 1 };
    for (const a of achievements) {
      if (today[a.kind] >= a.target) reach(a.id, day);
    }
  });

  const values = { day: best, streak: longest, total, days: days.length };
  const out = {};
  for (const a of achievements) out[a.id] = { value: values[a.kind], earnedOn: firstDay[a.id] ?? null };
  return out;
}

export const earnedIds = (steps, goal) => {
  const p = progress(steps, goal);
  return achievements.filter((a) => p[a.id].earnedOn).map((a) => a.id);
};

// The parts a medal is made from. Names and colours are here; art.js draws each shape,
// emblem and pattern by its key, so add any new key there too.
export const SHAPES = [
  { key: "circle", name: "round" }, { key: "scallop", name: "scalloped" }, { key: "hexagon", name: "hexagon" },
  { key: "octagon", name: "octagon" }, { key: "star", name: "star" }, { key: "burst", name: "sunburst" },
  { key: "shield", name: "shield" }, { key: "diamond", name: "diamond" },
];

export const METALS = [
  { name: "Gold", base: "#FFC93C", light: "#FFE08A", dark: "#A8741A" },
  { name: "Silver", base: "#C9D3DE", light: "#EEF2F6", dark: "#5E6D80" },
  { name: "Bronze", base: "#D9894A", light: "#F2B984", dark: "#7F431B" },
  { name: "Rose gold", base: "#F4A3B5", light: "#FBD3DC", dark: "#A63D60" },
  { name: "Jade", base: "#3DB489", light: "#9BE3C4", dark: "#1B634A" },
  { name: "Sapphire", base: "#4A66E0", light: "#A9B8F4", dark: "#22337F" },
  { name: "Ruby", base: "#E2453C", light: "#F5A29A", dark: "#82201A" },
  { name: "Amethyst", base: "#9A6BE0", light: "#D3BDF5", dark: "#4F2D8E" },
  { name: "Obsidian", base: "#3A4760", light: "#7D8BA6", dark: "#121A2A" },
  { name: "Pearl", base: "#EFE8D4", light: "#FFFFFF", dark: "#8C7F5A" },
  { name: "Lagoon", base: "#2BB3C0", light: "#A3E6EC", dark: "#0F5A62" },
  { name: "Ember", base: "#F4792B", light: "#FFC199", dark: "#8A3608" },
];

export const EMBLEMS = [
  { key: "star", name: "a star" }, { key: "feet", name: "footprints" }, { key: "mountain", name: "a mountain" },
  { key: "sun", name: "a sun" }, { key: "bolt", name: "a lightning bolt" }, { key: "heart", name: "a heart" },
  { key: "leaf", name: "a leaf" }, { key: "crown", name: "a crown" }, { key: "flag", name: "a flag" },
  { key: "moon", name: "a moon" }, { key: "compass", name: "a compass" },
];

export const RINGS = ["none", "solid", "dashed", "dotted", "double"];
export const PATTERNS = ["plain", "rays", "rings", "dots", "stripes"];
export const RIBBONS = ["crossed", "solid", "stripe", "twin", "halves"];
export const RIBBON_COLORS = ["#FF5C8A", "#FFC93C", "#7FD1E8", "#3DB489", "#2BB3C0", "#FDF8E8", "#3F5BD9", "#F4792B", "#8E5BD9", "#E2453C"];

// mulberry32 is a small seeded random number generator: the same seed always gives the
// same numbers, which is what keeps a medal looking the same every time it's drawn.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// medalDesign turns a seed into a whole medal. signature is the part that has to differ
// between any two medals, so no two of them ever look alike.
export function medalDesign(seed) {
  const rand = mulberry32(seed);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const shape = pick(SHAPES);
  const metal = pick(METALS);
  const emblem = pick(EMBLEMS);
  const ribbonA = pick(RIBBON_COLORS);
  let ribbonB = pick(RIBBON_COLORS);
  if (ribbonB === ribbonA) ribbonB = RIBBON_COLORS[(RIBBON_COLORS.indexOf(ribbonA) + 3) % RIBBON_COLORS.length];
  return {
    seed,
    shape: shape.key,
    metal,
    emblem: emblem.key,
    inverted: rand() < 0.35,
    ring: pick(RINGS),
    pattern: pick(PATTERNS),
    turn: Math.floor(rand() * 8) * 22.5,
    ribbon: { style: pick(RIBBONS), colors: [ribbonA, ribbonB] },
    name: `${metal.name} ${shape.name} medal with ${emblem.name}`,
    signature: `${shape.key}/${metal.name}/${emblem.key}`,
    serial: seed.toString(16).toUpperCase().padStart(8, "0"),
  };
}

const MAX_SEED = 0xffff_ffff;

// newSeed picks a random seed whose medal doesn't look like any in taken (a list of seeds).
// There are over a thousand looks and only a few dozen medals, so it finds one quickly.
export function newSeed(taken, random = Math.random) {
  const used = new Set(taken.map((s) => medalDesign(s).signature));
  for (;;) {
    const seed = Math.floor(random() * (MAX_SEED + 1)) >>> 0;
    if (!used.has(medalDesign(seed).signature)) return seed;
  }
}

export const isSeed = (n) => Number.isInteger(n) && n >= 0 && n <= MAX_SEED;

// A medal earned while storage wouldn't save still needs a look, so it gets one from its id.
function fallbackSeed(id) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

export const designFor = (id, seeds) => medalDesign(seeds[id] ?? fallbackSeed(id));

function progressText(a, value) {
  if (a.target === 1) return "Not yet";
  if (a.kind === "streak") return `Best run: ${plural(value, "day")} of ${a.target}`;
  if (a.kind === "days") return `${commas(value)} of ${commas(a.target)} days`;
  if (a.kind === "day") return `Best day: ${commas(value)} of ${commas(a.target)}`;
  return `${commas(value)} of ${commas(a.target)} steps`;
}

// buildMedals is the view for the medals screen.
export function buildMedals(steps, goal, seeds, walker) {
  const p = progress(steps, goal);
  let latest = null;
  const groups = GROUPS.map((g) => ({
    title: g.title,
    medals: g.list.map((a) => {
      const { value, earnedOn } = p[a.id];
      const m = { id: a.id, name: a.name, text: a.text, earned: Boolean(earnedOn) };
      if (earnedOn) {
        m.design = designFor(a.id, seeds);
        m.earnedText = `Earned ${fullDay(parseDay(earnedOn))}`;
        if (!latest || earnedOn >= latest.on) latest = { on: earnedOn, medal: m };
      } else {
        m.pct = Math.min((value / a.target) * 100, 100).toFixed(1);
        m.progressText = progressText(a, value);
      }
      return m;
    }),
  }));
  const earned = groups.reduce((n, g) => n + g.medals.filter((m) => m.earned).length, 0);
  return { walker, groups, earned, count: achievements.length, latest: latest?.medal ?? null };
}

// newMedalsView is what the Day screen shows straight after a save earns medals.
export function newMedalsView(ids, seeds) {
  return ids.map((id) => {
    const a = achievementById(id);
    return { id, name: a.name, text: a.text, design: designFor(id, seeds) };
  });
}
