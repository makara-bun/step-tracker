// Everything is saved in the browser as one JSON value. The names start with pip-steps
// because a static host can share browser storage between every site on the same domain.
import { DEFAULT_WEEKLY_GOAL, MAX_MINUTES, MAX_WEEKLY_GOAL, MIN_WEEKLY_GOAL } from "./kettlebell.js";
import { isMedal, newMedal } from "./medals.js";
import { DEFAULT_GOAL, MAX_STEPS, parseDay } from "./views.js";

export const STORE_KEY = "pip-steps:data";
const DAMAGED_KEY = "pip-steps:damaged";
const LAST_BACKUP_KEY = "pip-steps:last-backup";

const BACKUP_APP = "pip-steps";
// Version 2 added medals saved as { seed, style }, and version 3 added kettlebell
// sessions and the weekly target. Older versions still restore.
const BACKUP_VERSION = 3;
const MIN_GOAL = 100;

const isCount = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;

// clean checks a saved or imported value and returns it in the stored shape. It throws
// on anything unexpected, so bad data is refused whole rather than half-loaded.
function clean(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("not an object");
  const raw = value.steps ?? {};
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error("steps is not a map");
  const steps = {};
  for (const [day, n] of Object.entries(raw)) {
    if (!parseDay(day)) throw new Error(`bad date ${day}`);
    if (!isCount(n, 0, MAX_STEPS)) throw new Error(`bad steps on ${day}`);
    if (n > 0) steps[day] = n;
  }
  const goal = value.goal ?? DEFAULT_GOAL;
  if (!isCount(goal, MIN_GOAL, MAX_STEPS)) throw new Error("bad goal");
  const walker = value.walker ?? 0;
  if (!Number.isInteger(walker)) throw new Error("bad walker");
  // medals holds each medal's design, keyed by achievement id. See isMedal in medals.js.
  const rawMedals = value.medals ?? {};
  if (typeof rawMedals !== "object" || rawMedals === null || Array.isArray(rawMedals)) throw new Error("medals is not a map");
  const medals = {};
  for (const [id, medal] of Object.entries(rawMedals)) {
    if (!/^[a-z0-9-]{1,40}$/.test(id) || !isMedal(medal)) throw new Error(`bad medal ${id}`);
    medals[id] = typeof medal === "number" ? medal : { seed: medal.seed, style: medal.style };
  }
  // kettlebell holds each training day's minutes. 0 means the time wasn't noted.
  const rawSessions = value.kettlebell ?? {};
  if (typeof rawSessions !== "object" || rawSessions === null || Array.isArray(rawSessions)) throw new Error("kettlebell is not a map");
  const kettlebell = {};
  for (const [day, minutes] of Object.entries(rawSessions)) {
    if (!parseDay(day)) throw new Error(`bad date ${day}`);
    if (!isCount(minutes, 0, MAX_MINUTES)) throw new Error(`bad minutes on ${day}`);
    kettlebell[day] = minutes;
  }
  const weeklyGoal = value.weeklyGoal ?? DEFAULT_WEEKLY_GOAL;
  if (!isCount(weeklyGoal, MIN_WEEKLY_GOAL, MAX_WEEKLY_GOAL)) throw new Error("bad weekly goal");
  return { steps, goal, walker, medals, kettlebell, weeklyGoal };
}

const empty = () => ({ steps: {}, goal: DEFAULT_GOAL, walker: 0, medals: {}, kettlebell: {}, weeklyGoal: DEFAULT_WEEKLY_GOAL });

// createStore works with anything shaped like localStorage. Writes throw if the browser
// refuses them, for example when storage is full, so the caller can say it didn't save.
// random picks medal designs, and tests can pass their own.
export function createStore(storage, random = Math.random) {
  let damaged = false;

  function load() {
    const text = storage.getItem(STORE_KEY);
    if (text === null) return empty();
    try {
      return clean(JSON.parse(text));
    } catch {
      // Starting fresh would overwrite this on the next save, so keep a copy first.
      if (!damaged) {
        damaged = true;
        try {
          storage.setItem(DAMAGED_KEY, text);
        } catch {
          // nowhere left to put it
        }
      }
      return empty();
    }
  }

  const save = (data) => storage.setItem(STORE_KEY, JSON.stringify(data));

  function update(change) {
    const data = load();
    change(data);
    save(data);
  }

  return {
    // wasDamaged says whether saved data had to be set aside because it couldn't be read.
    wasDamaged: () => damaged,

    steps: (day) => load().steps[day] ?? 0,

    setSteps(day, steps) {
      update((data) => {
        if (steps > 0) data.steps[day] = steps;
        else delete data.steps[day];
      });
    },

    // addSteps adds to the day's total, capped at the maximum, and returns the new total.
    addSteps(day, steps) {
      let total = 0;
      update((data) => {
        total = Math.min((data.steps[day] ?? 0) + steps, MAX_STEPS);
        data.steps[day] = total;
      });
      return total;
    },

    // monthSteps returns the logged steps in a month ("2024-03"), keyed by day of the month.
    monthSteps(month) {
      const out = {};
      for (const [day, n] of Object.entries(load().steps)) {
        if (day.startsWith(`${month}-`)) out[Number(day.slice(8))] = n;
      }
      return out;
    },

    // yearSteps returns per-month totals for a year ("2024"), keyed by month number.
    yearSteps(year) {
      const out = {};
      for (const [day, n] of Object.entries(load().steps)) {
        if (!day.startsWith(`${year}-`)) continue;
        const month = Number(day.slice(5, 7));
        out[month] ??= { steps: 0, activeDays: 0 };
        out[month].steps += n;
        out[month].activeDays++;
      }
      return out;
    },

    // totals counts the days with steps logged and all the steps on them.
    totals() {
      const values = Object.values(load().steps);
      return { days: values.length, steps: values.reduce((sum, n) => sum + n, 0) };
    },

    allSteps: () => load().steps,

    // medalSeeds holds the saved design of every medal ever earned, keyed by achievement id.
    medalSeeds: () => load().medals,

    // awardMedals gives each of ids that doesn't have a medal yet a new random design,
    // unlike any other, and returns the ids that got one. A medal keeps its design for
    // good, so earning it again after its steps were changed isn't new.
    awardMedals(ids) {
      const data = load();
      const fresh = ids.filter((id) => data.medals[id] === undefined);
      if (fresh.length === 0) return [];
      for (const id of fresh) data.medals[id] = newMedal(Object.values(data.medals), random);
      save(data);
      return fresh;
    },

    // session is the minutes trained on a day, or null if there was no session.
    session: (day) => load().kettlebell[day] ?? null,
    setSession: (day, minutes) => update((data) => { data.kettlebell[day] = minutes; }),
    removeSession: (day) => update((data) => { delete data.kettlebell[day]; }),
    allSessions: () => load().kettlebell,

    // trainingTotals counts the sessions and all the minutes noted on them.
    trainingTotals() {
      const values = Object.values(load().kettlebell);
      return { sessions: values.length, minutes: values.reduce((sum, n) => sum + n, 0) };
    },

    weeklyGoal: () => load().weeklyGoal,
    setWeeklyGoal: (goal) => update((data) => { data.weeklyGoal = goal; }),

    goal: () => load().goal,
    setGoal: (goal) => update((data) => { data.goal = goal; }),

    // walkerId is the chosen character, or 0 if none has been picked.
    walkerId: () => load().walker,
    setWalkerId: (id) => update((data) => { data.walker = id; }),

    // clearAll deletes all steps and settings. The theme belongs to the device, so it stays.
    clearAll() {
      storage.removeItem(STORE_KEY);
      storage.removeItem(LAST_BACKUP_KEY);
      storage.removeItem(DAMAGED_KEY);
    },

    exportBackup(now) {
      return `${JSON.stringify({ app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now.toISOString(), ...load() }, null, 2)}\n`;
    },

    // restore replaces everything saved with a backup that parseBackup has already checked.
    restore(backup) {
      const { steps, goal, walker, medals, kettlebell, weeklyGoal } = backup;
      save({ steps, goal, walker, medals, kettlebell, weeklyGoal });
    },

    lastBackup: () => storage.getItem(LAST_BACKUP_KEY),
    noteBackup: (now) => storage.setItem(LAST_BACKUP_KEY, now.toISOString()),
  };
}

// parseBackup reads a backup file's text. It throws an Error with a message that's fit
// to show the user, and returns the checked data along with how much of it there is.
export function parseBackup(text) {
  const notBackup = "That file isn't a Pip Steps backup, so nothing was changed.";
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error(notBackup);
  }
  if (value?.app !== BACKUP_APP) throw new Error(notBackup);
  if (!Number.isInteger(value.version) || value.version > BACKUP_VERSION) {
    throw new Error("That backup came from a newer version of Pip Steps, so nothing was changed.");
  }
  let data;
  try {
    data = clean(value);
  } catch {
    throw new Error("That backup is damaged, so nothing was changed.");
  }
  const counts = Object.values(data.steps);
  return {
    ...data,
    days: counts.length,
    totalSteps: counts.reduce((sum, n) => sum + n, 0),
    sessions: Object.keys(data.kettlebell).length,
  };
}
