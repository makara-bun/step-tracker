// Achievements, and the random designs of the medals they give. Nothing here touches the
// page or storage, so it can all be tested in Node.
import { DEFAULT_WEEKLY_GOAL, minutesText, trainingRun } from "./kettlebell.js";
import { METERS_PER_STEP, addDays, commas, fullDay, parseDay, plural } from "./views.js";

const MARATHON_STEPS = Math.ceil(42_195 / METERS_PER_STEP);

// Each achievement's id is what its medal's design is saved under, so keep ids stable.
// kind says what is counted: the best single day, the longest run of days at the goal,
// how many days reached the goal, all the steps ever logged, or how many days have steps.
// The kettlebell kinds are the longest run of weeks at the weekly target, how many
// sessions there have been, and all the minutes trained.
// tier, from 1 to 4, is how hard it is. Harder medals get fancier trims in art.js. Each
// group starts small, so there's always a medal within a day or two's reach.
const GROUPS = [
  {
    title: "Big days",
    list: [
      { id: "day-1k", kind: "day", target: 1_000, tier: 1, name: "Off the couch", text: "Walk 1,000 steps in a day" },
      { id: "day-2500", kind: "day", target: 2_500, tier: 1, name: "Out the door", text: "Walk 2,500 steps in a day" },
      { id: "day-5k", kind: "day", target: 5_000, tier: 1, name: "Warmed up", text: "Walk 5,000 steps in a day" },
      { id: "day-7500", kind: "day", target: 7_500, tier: 2, name: "Steady stride", text: "Walk 7,500 steps in a day" },
      { id: "day-10k", kind: "day", target: 10_000, tier: 2, name: "Ten thousand", text: "Walk 10,000 steps in a day" },
      { id: "day-15k", kind: "day", target: 15_000, tier: 3, name: "Go-getter", text: "Walk 15,000 steps in a day" },
      { id: "day-20k", kind: "day", target: 20_000, tier: 3, name: "Long haul", text: "Walk 20,000 steps in a day" },
      { id: "day-30k", kind: "day", target: 30_000, tier: 4, name: "Trailblazer", text: "Walk 30,000 steps in a day" },
      { id: "day-marathon", kind: "day", target: MARATHON_STEPS, tier: 4, name: "Marathon day", text: `Walk a marathon in a day, about ${commas(MARATHON_STEPS)} steps` },
    ],
  },
  {
    title: "Goal streaks",
    list: [
      { id: "goal-1", kind: "streak", target: 1, tier: 1, name: "Flag planted", text: "Reach your daily goal" },
      { id: "goal-2", kind: "streak", target: 2, tier: 1, name: "Back for more", text: "Reach your goal 2 days in a row" },
      { id: "goal-3", kind: "streak", target: 3, tier: 1, name: "Hat trick", text: "Reach your goal 3 days in a row" },
      { id: "goal-5", kind: "streak", target: 5, tier: 2, name: "High five", text: "Reach your goal 5 days in a row" },
      { id: "goal-7", kind: "streak", target: 7, tier: 2, name: "Full week", text: "Reach your goal 7 days in a row" },
      { id: "goal-14", kind: "streak", target: 14, tier: 3, name: "Fortnight", text: "Reach your goal 14 days in a row" },
      { id: "goal-30", kind: "streak", target: 30, tier: 3, name: "Month strong", text: "Reach your goal 30 days in a row" },
      { id: "goal-100", kind: "streak", target: 100, tier: 4, name: "Unstoppable", text: "Reach your goal 100 days in a row" },
    ],
  },
  {
    // Unlike streaks, these never reset, so a missed day doesn't cost any progress.
    title: "Goal days",
    list: [
      { id: "goals-5", kind: "goals", target: 5, tier: 1, name: "Five flags", text: "Reach your goal on 5 days, in a row or not" },
      { id: "goals-10", kind: "goals", target: 10, tier: 2, name: "Flag collector", text: "Reach your goal on 10 days" },
      { id: "goals-25", kind: "goals", target: 25, tier: 2, name: "Summit regular", text: "Reach your goal on 25 days" },
      { id: "goals-50", kind: "goals", target: 50, tier: 3, name: "Fifty flags", text: "Reach your goal on 50 days" },
      { id: "goals-100", kind: "goals", target: 100, tier: 3, name: "Flag century", text: "Reach your goal on 100 days" },
      { id: "goals-250", kind: "goals", target: 250, tier: 4, name: "Peak legend", text: "Reach your goal on 250 days" },
    ],
  },
  {
    title: "All-time steps",
    list: [
      { id: "total-10k", kind: "total", target: 10_000, tier: 1, name: "First 10K", text: "Walk 10,000 steps in all" },
      { id: "total-25k", kind: "total", target: 25_000, tier: 1, name: "On a roll", text: "Walk 25,000 steps in all" },
      { id: "total-50k", kind: "total", target: 50_000, tier: 1, name: "Fifty grand", text: "Walk 50,000 steps in all" },
      { id: "total-100k", kind: "total", target: 100_000, tier: 2, name: "100K club", text: "Walk 100,000 steps in all" },
      { id: "total-250k", kind: "total", target: 250_000, tier: 2, name: "Quarter million", text: "Walk 250,000 steps in all" },
      { id: "total-500k", kind: "total", target: 500_000, tier: 3, name: "Half a million", text: "Walk 500,000 steps in all" },
      { id: "total-1m", kind: "total", target: 1_000_000, tier: 3, name: "Millionaire", text: "Walk 1,000,000 steps in all" },
      { id: "total-5m", kind: "total", target: 5_000_000, tier: 4, name: "Five million", text: "Walk 5,000,000 steps in all" },
    ],
  },
  {
    title: "Days logged",
    list: [
      { id: "days-1", kind: "days", target: 1, tier: 1, name: "First steps", text: "Log your steps on any day" },
      { id: "days-3", kind: "days", target: 3, tier: 1, name: "Habit forming", text: "Log steps on 3 days" },
      { id: "days-10", kind: "days", target: 10, tier: 1, name: "Getting going", text: "Log steps on 10 days" },
      { id: "days-25", kind: "days", target: 25, tier: 2, name: "Keeping at it", text: "Log steps on 25 days" },
      { id: "days-50", kind: "days", target: 50, tier: 2, name: "Regular", text: "Log steps on 50 days" },
      { id: "days-100", kind: "days", target: 100, tier: 3, name: "Centurion", text: "Log steps on 100 days" },
      { id: "days-365", kind: "days", target: 365, tier: 4, name: "Year of steps", text: "Log steps on 365 days" },
    ],
  },
  {
    title: "Kettlebell weeks",
    list: [
      { id: "kb-weeks-1", kind: "weeks", target: 1, tier: 1, name: "Week one", text: "Hit your weekly kettlebell target" },
      { id: "kb-weeks-2", kind: "weeks", target: 2, tier: 1, name: "Two for two", text: "Hit your weekly target 2 weeks in a row" },
      { id: "kb-weeks-4", kind: "weeks", target: 4, tier: 2, name: "Month of iron", text: "Hit your weekly target 4 weeks in a row" },
      { id: "kb-weeks-8", kind: "weeks", target: 8, tier: 2, name: "Swing state", text: "Hit your weekly target 8 weeks in a row" },
      { id: "kb-weeks-12", kind: "weeks", target: 12, tier: 3, name: "Quarter strong", text: "Hit your weekly target 12 weeks in a row" },
      { id: "kb-weeks-26", kind: "weeks", target: 26, tier: 3, name: "Half a year", text: "Hit your weekly target 26 weeks in a row" },
      { id: "kb-weeks-52", kind: "weeks", target: 52, tier: 4, name: "Iron year", text: "Hit your weekly target 52 weeks in a row" },
    ],
  },
  {
    title: "Kettlebell sessions",
    list: [
      { id: "kb-sessions-1", kind: "sessions", target: 1, tier: 1, name: "First swing", text: "Log a kettlebell session" },
      { id: "kb-sessions-5", kind: "sessions", target: 5, tier: 1, name: "Grip it", text: "Log 5 kettlebell sessions" },
      { id: "kb-sessions-10", kind: "sessions", target: 10, tier: 1, name: "Ten bells", text: "Log 10 kettlebell sessions" },
      { id: "kb-sessions-25", kind: "sessions", target: 25, tier: 2, name: "Chalked up", text: "Log 25 kettlebell sessions" },
      { id: "kb-sessions-50", kind: "sessions", target: 50, tier: 2, name: "Bell ringer", text: "Log 50 kettlebell sessions" },
      { id: "kb-sessions-100", kind: "sessions", target: 100, tier: 3, name: "Hundred bells", text: "Log 100 kettlebell sessions" },
      { id: "kb-sessions-250", kind: "sessions", target: 250, tier: 4, name: "Cast iron", text: "Log 250 kettlebell sessions" },
    ],
  },
  {
    title: "Kettlebell time",
    list: [
      { id: "kb-minutes-60", kind: "minutes", target: 60, tier: 1, name: "First hour", text: "Train for 1 hour in all" },
      { id: "kb-minutes-300", kind: "minutes", target: 300, tier: 1, name: "Five hours", text: "Train for 5 hours in all" },
      { id: "kb-minutes-600", kind: "minutes", target: 600, tier: 2, name: "Ten hours", text: "Train for 10 hours in all" },
      { id: "kb-minutes-1500", kind: "minutes", target: 1_500, tier: 2, name: "Day of iron", text: "Train for 25 hours in all" },
      { id: "kb-minutes-3000", kind: "minutes", target: 3_000, tier: 3, name: "Fifty hours", text: "Train for 50 hours in all" },
      { id: "kb-minutes-6000", kind: "minutes", target: 6_000, tier: 4, name: "Hundred hours", text: "Train for 100 hours in all" },
    ],
  },
];

// The kinds that steps earn. The rest come from kettlebell sessions.
const STEP_KINDS = new Set(["day", "streak", "goals", "total", "days"]);

// Before any training, or when only steps matter.
const NO_TRAINING = { sessions: {}, goal: DEFAULT_WEEKLY_GOAL };

export const achievements = GROUPS.flatMap((g) => g.list);

export const achievementById = (id) => achievements.find((a) => a.id === id);

// progress works out, for every achievement, how far the logged steps and kettlebell
// sessions have got and the day it was first reached. It follows them as they are now, so
// a medal comes and goes with what earned it. Its design is kept either way. training is
// { sessions, goal }: the minutes trained on each day, and the weekly target.
export function progress(steps, goal, training = NO_TRAINING) {
  const days = Object.keys(steps).sort();
  const firstDay = {};
  const reach = (id, day) => { firstDay[id] ??= day; };

  let best = 0;
  let total = 0;
  let streak = 0;
  let longest = 0;
  let goals = 0;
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
      goals++;
    }
    const today = { day: n, streak: n >= goal ? streak : 0, goals, total, days: i + 1 };
    for (const a of achievements) {
      if (today[a.kind] >= a.target) reach(a.id, day);
    }
  });

  const run = trainingRun(training.sessions, training.goal, (day, now) => {
    for (const a of achievements) {
      if (now[a.kind] >= a.target) reach(a.id, day);
    }
  });

  const values = {
    day: best, streak: longest, goals, total, days: days.length,
    weeks: run.longest, sessions: run.sessions, minutes: run.minutes,
  };
  const out = {};
  for (const a of achievements) out[a.id] = { value: values[a.kind], earnedOn: firstDay[a.id] ?? null };
  return out;
}

export const earnedIds = (steps, goal, training = NO_TRAINING) => {
  const p = progress(steps, goal, training);
  return achievements.filter((a) => p[a.id].earnedOn).map((a) => a.id);
};

// nextMedal finds the medal that takes the fewest more steps today to earn, and says how
// many. today is the day's key. It's null once nothing more can be earned today.
export function nextMedal(steps, goal, today) {
  const now = steps[today] ?? 0;
  const p = progress(steps, goal);
  // Reaching the goal today can finish a streak or a count of goal days.
  const atGoal = now < goal ? progress({ ...steps, [today]: goal }, goal) : p;
  const total = Object.values(steps).reduce((sum, n) => sum + n, 0);
  const daysLogged = Object.keys(steps).length;

  const needs = (a) => {
    if (a.kind === "day") return a.target - now;
    if (a.kind === "total") return a.target - total;
    if (a.kind === "days") return now === 0 && daysLogged + 1 >= a.target ? 1 : Infinity;
    return now < goal && atGoal[a.id].earnedOn ? goal - now : Infinity;
  };

  let best = null;
  for (const a of achievements) {
    if (p[a.id].earnedOn || !STEP_KINDS.has(a.kind)) continue;
    const more = needs(a);
    if (more > 0 && more < Infinity && (!best || more < best.more)) best = { more, a };
  }
  if (!best) return null;
  const { more, a } = best;
  return {
    id: a.id,
    name: a.name,
    tier: a.tier,
    more,
    text: a.kind === "days" ? "Log any steps today to earn" : `${plural(more, "more step")} today earns`,
  };
}

// Medal designs come in styles. Style 1 is how the first medals were drawn, and a medal
// keeps the style it was earned in, so its look never changes. New medals get STYLE.
// A saved medal is a bare seed for style 1, or { seed, style } for any later style.
export const STYLE = 2;

// How much of each list below style 1 can pick from. Later styles can only add to the end
// of a list, never change or reorder what's there, or old medals would change their look.
const STYLE_1 = { shapes: 8, metals: 12, emblems: 11, rings: 5, patterns: 5, ribbons: 5, ribbonColors: 10 };

// The parts a medal is made from. Names and colours are here; art.js draws each shape,
// emblem and pattern by its key, so add any new key there too.
export const SHAPES = [
  { key: "circle", name: "round" }, { key: "scallop", name: "scalloped" }, { key: "hexagon", name: "hexagon" },
  { key: "octagon", name: "octagon" }, { key: "star", name: "star" }, { key: "burst", name: "sunburst" },
  { key: "shield", name: "shield" }, { key: "diamond", name: "diamond" },
  // style 2
  { key: "pentagon", name: "pentagon" }, { key: "cog", name: "cog" }, { key: "flower", name: "flower" },
  { key: "badge", name: "badge" },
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
  // style 2
  { name: "Mint", base: "#7FDDB5", light: "#CFF5E3", dark: "#1F7553" },
  { name: "Citrine", base: "#D9CF3A", light: "#F3EEA6", dark: "#6E6812" },
  { name: "Sky", base: "#7FC8F8", light: "#CDEAFD", dark: "#1F6595" },
  { name: "Coral", base: "#FF8A73", light: "#FFCBBF", dark: "#9C3522" },
];

export const EMBLEMS = [
  { key: "star", name: "a star" }, { key: "feet", name: "footprints" }, { key: "mountain", name: "a mountain" },
  { key: "sun", name: "a sun" }, { key: "bolt", name: "a lightning bolt" }, { key: "heart", name: "a heart" },
  { key: "leaf", name: "a leaf" }, { key: "crown", name: "a crown" }, { key: "flag", name: "a flag" },
  { key: "moon", name: "a moon" }, { key: "compass", name: "a compass" },
  // style 2
  { key: "flame", name: "a flame" }, { key: "trophy", name: "a trophy" }, { key: "tree", name: "a pine tree" },
  { key: "snowflake", name: "a snowflake" }, { key: "wave", name: "waves" }, { key: "clover", name: "a clover" },
  { key: "shoe", name: "a sneaker" },
];

export const RINGS = ["none", "solid", "dashed", "dotted", "double", /* style 2 */ "ticks", "beaded"];
export const PATTERNS = ["plain", "rays", "rings", "dots", "stripes", /* style 2 */ "waves", "petals"];
export const RIBBONS = ["crossed", "solid", "stripe", "twin", "halves", /* style 2 */ "edges", "chevron"];
export const RIBBON_COLORS = [
  "#FF5C8A", "#FFC93C", "#7FD1E8", "#3DB489", "#2BB3C0", "#FDF8E8", "#3F5BD9", "#F4792B", "#8E5BD9", "#E2453C",
  /* style 2 */ "#14233B", "#C9D3DE",
];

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

// medalDesign turns a seed into a whole medal, in the given style. signature is the part
// that has to differ between any two medals, so no two of them ever look alike.
export function medalDesign(seed, style = STYLE) {
  const rand = mulberry32(seed);
  const from = (list, part) => (style === 1 ? list.slice(0, STYLE_1[part]) : list);
  const pick = (list, part) => {
    const options = from(list, part);
    return options[Math.floor(rand() * options.length)];
  };
  const colors = from(RIBBON_COLORS, "ribbonColors");
  const shape = pick(SHAPES, "shapes");
  const metal = pick(METALS, "metals");
  const emblem = pick(EMBLEMS, "emblems");
  const ribbonA = pick(RIBBON_COLORS, "ribbonColors");
  let ribbonB = pick(RIBBON_COLORS, "ribbonColors");
  if (ribbonB === ribbonA) ribbonB = colors[(colors.indexOf(ribbonA) + 3) % colors.length];
  return {
    seed,
    style,
    shape: shape.key,
    metal,
    emblem: emblem.key,
    inverted: rand() < 0.35,
    ring: pick(RINGS, "rings"),
    pattern: pick(PATTERNS, "patterns"),
    turn: Math.floor(rand() * 8) * 22.5,
    ribbon: { style: pick(RIBBONS, "ribbons"), colors: [ribbonA, ribbonB] },
    name: `${metal.name} ${shape.name} medal with ${emblem.name}`,
    signature: `${shape.key}/${metal.name}/${emblem.key}`,
    serial: seed.toString(16).toUpperCase().padStart(8, "0"),
  };
}

const MAX_SEED = 0xffff_ffff;

export const isSeed = (n) => Number.isInteger(n) && n >= 0 && n <= MAX_SEED;

// isMedal checks a saved medal: a bare seed from style 1, or { seed, style }.
export function isMedal(m) {
  if (isSeed(m)) return true;
  if (typeof m !== "object" || m === null || Array.isArray(m)) return false;
  return Object.keys(m).length === 2 && isSeed(m.seed) && Number.isInteger(m.style) && m.style >= 2 && m.style <= STYLE;
}

export const savedDesign = (m) => (typeof m === "number" ? medalDesign(m, 1) : medalDesign(m.seed, m.style));

// newMedal picks a random design, in the newest style, that doesn't look like any of the
// saved medals in taken. There are thousands of looks and a few dozen medals, so it finds
// one quickly.
export function newMedal(taken, random = Math.random) {
  const used = new Set(taken.map((m) => savedDesign(m).signature));
  for (;;) {
    const seed = Math.floor(random() * (MAX_SEED + 1)) >>> 0;
    if (!used.has(medalDesign(seed).signature)) return { seed, style: STYLE };
  }
}

// A medal earned while storage wouldn't save still needs a look, so it gets one from its id.
function fallbackSeed(id) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

export const designFor = (id, saved) => (saved[id] === undefined ? medalDesign(fallbackSeed(id)) : savedDesign(saved[id]));

function progressText(a, value) {
  if (a.target === 1) return "Not yet";
  if (a.kind === "streak") return `Best run: ${plural(value, "day")} of ${a.target}`;
  if (a.kind === "goals") return `${commas(value)} of ${commas(a.target)} goal days`;
  if (a.kind === "days") return `${commas(value)} of ${commas(a.target)} days`;
  if (a.kind === "day") return `Best day: ${commas(value)} of ${commas(a.target)}`;
  if (a.kind === "weeks") return `Best run: ${plural(value, "week")} of ${a.target}`;
  if (a.kind === "sessions") return `${commas(value)} of ${commas(a.target)} sessions`;
  if (a.kind === "minutes") return `${minutesText(value)} of ${minutesText(a.target)}`;
  return `${commas(value)} of ${commas(a.target)} steps`;
}

// How many unearned medals the medals screen puts up top as the closest to being earned.
const NEXT_UP = 3;

// buildMedals is the view for the medals screen.
export function buildMedals(steps, goal, saved, walker, training = NO_TRAINING) {
  const p = progress(steps, goal, training);
  let latest = null;
  const waiting = [];
  const groups = GROUPS.map((g) => {
    const medals = g.list.map((a) => {
      const { value, earnedOn } = p[a.id];
      const m = { id: a.id, name: a.name, text: a.text, tier: a.tier, earned: Boolean(earnedOn) };
      if (earnedOn) {
        m.design = designFor(a.id, saved);
        m.earnedText = `Earned ${fullDay(parseDay(earnedOn))}`;
        if (!latest || earnedOn >= latest.on) latest = { on: earnedOn, medal: m };
      } else {
        m.pct = Math.min((value / a.target) * 100, 100).toFixed(1);
        m.progressText = progressText(a, value);
        waiting.push(m);
      }
      return m;
    });
    return { title: g.title, medals, earned: medals.filter((m) => m.earned).length };
  });
  // The closest first. sort is stable, so ties keep the list's order, easiest first.
  const nextUp = waiting.sort((a, b) => Number(b.pct) - Number(a.pct)).slice(0, NEXT_UP);
  const earned = groups.reduce((n, g) => n + g.earned, 0);
  return {
    walker,
    groups,
    earned,
    count: achievements.length,
    pct: ((earned / achievements.length) * 100).toFixed(1),
    latest: latest?.medal ?? null,
    nextUp,
  };
}

// newMedalsView is what the Day screen shows straight after a save earns medals.
export function newMedalsView(ids, saved) {
  return ids.map((id) => {
    const a = achievementById(id);
    return { id, name: a.name, text: a.text, tier: a.tier, design: designFor(id, saved) };
  });
}
