// Tests for the browser app. Run with: npm test
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { landmark, medalArt, medalEmblemKeys, medalShapeKeys } from "../docs/js/art.js";
import {
  EMBLEMS, PATTERNS, RIBBONS, RINGS, SHAPES, STYLE, achievements, medalDesign, newMedal, nextMedal, progress, savedDesign,
} from "../docs/js/medals.js";
import { minutesText, weekStart } from "../docs/js/kettlebell.js";
import { page, submit } from "../docs/js/pages.js";
import { STORE_KEY, createStore, parseBackup } from "../docs/js/store.js";
import {
  DEFAULT_GOAL, MAX_STEPS, addDays, buildDay, buildMonth, buildYear, commas, compare, dayKey, landmarkArt, niceCeil,
  parseCount, parseDay, shortSteps, utcDate, walkers,
} from "../docs/js/views.js";

function fakeStorage(initial = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
  };
}

const newStore = () => createStore(fakeStorage());
const TODAY = utcDate(2024, 2, 20); // 20 March 2024
const DAY = "2024-03-10";
const show = (store, hash, opts) => page(store, hash, TODAY, opts).html;

// Mirrors what a redraw does after a form, for the tests that read the result.
function act(store, action, fields, date = DAY, hash = `#/day/${date}`) {
  const result = submit(store, action, fields, date);
  return { ...result, html: show(store, hash, result.opts) };
}

test("saving and adding steps", () => {
  const store = newStore();
  assert.match(act(store, "steps", { steps: "4,000" }).html, /4,000 to the flag/);

  const crossed = act(store, "add", { steps: "4000" }).html;
  assert.match(crossed, /Pip reached the flag\./);
  assert.match(crossed, /class="confetti"/, "crossing the goal should celebrate");

  assert.doesNotMatch(act(store, "add", { steps: "500" }).html, /class="confetti"/, "confetti should only fire on first crossing");
  assert.equal(store.steps(DAY), 8500);
});

test("adding caps the total", () => {
  const store = newStore();
  act(store, "steps", { steps: "199999" });
  act(store, "add", { steps: "500" });
  assert.equal(store.steps(DAY), MAX_STEPS);
});

test("invalid steps keep the input and explain", () => {
  const store = newStore();
  for (const bad of ["", "abc", "-5", "1.5", "200001"]) {
    const { html } = act(store, "steps", { steps: bad });
    assert.match(html, /Enter a whole number/, `${bad}: missing error`);
    assert.equal(store.steps(DAY), 0, `${bad}: stored something`);
  }
  assert.match(act(store, "steps", { steps: "abc" }).html, /value="abc"/);
});

test("typed text can't become markup", () => {
  const { html } = act(newStore(), "steps", { steps: `"><script>alert(1)</script>` });
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
});

test("setting the goal", () => {
  const store = newStore();
  act(store, "steps", { steps: "9000" });
  for (const bad of ["", "abc", "50", "200001"]) act(store, "goal", { goal: bad });
  assert.equal(store.goal(), DEFAULT_GOAL, "invalid goals changed the goal");
  assert.equal(act(store, "goal", { goal: "abc" }).scrollTo, "#goal-row", "a goal error should stay on the goal row");

  const { html } = act(store, "goal", { goal: "5,000" });
  assert.equal(store.goal(), 5000);
  assert.match(html, /Pip reached the flag\./);
  assert.doesNotMatch(html, /class="confetti"/, "moving the flag shouldn't set off the confetti");

  act(store, "steps", { steps: "10000" });
  act(store, "add", { steps: "2500" });
  assert.equal(store.goal(), 5000, "saving steps changed the goal");
});

test("picking a walker", () => {
  const store = newStore();
  act(store, "steps", { steps: "9000" });
  assert.match(show(store, `#/day/${DAY}`), /Pip reached the flag\./, "Pip walks until another is picked");

  const { html } = act(store, "walker", { walker: "miso" });
  assert.match(html, /Miso reached the flag\./);
  assert.match(html, /Miso is 100\.0%/);
  assert.doesNotMatch(html, /class="confetti"/);

  for (const hash of [`#/day/${DAY}`, "#/month/2024-03", "#/year/2024", "#/month/2020-06"]) {
    assert.match(show(store, hash), /#F4792B/, `${hash} should draw Miso`);
  }

  act(store, "walker", { walker: "dragon" });
  assert.equal(store.walkerId(), 2, "unknown walker changed the saved choice");

  store.setWalkerId(99);
  assert.match(show(store, `#/day/${DAY}`), /Pip reached the flag\./, "an unknown saved ID falls back to Pip");
});

test("clearing all data", () => {
  const storage = fakeStorage();
  const store = createStore(storage);
  act(store, "steps", { steps: "9000" }, "2024-03-10");
  act(store, "steps", { steps: "1000" }, "2024-03-11");
  act(store, "steps", { steps: "0" }, "2024-03-12");
  act(store, "goal", { goal: "5000" });
  act(store, "walker", { walker: "nori" });
  store.noteBackup(new Date());
  storage.setItem("pip-steps:theme", "night");

  const confirm = show(store, "#/clear");
  assert.match(confirm, /2 days of steps/);
  assert.match(confirm, /10,000 steps in total/);
  assert.equal(store.totals().days, 2, "opening the confirmation changed the data");

  const result = act(store, "clear", {}, undefined, "#/");
  assert.equal(result.replaceWith, "#/");
  assert.equal(result.toast, "All data cleared.");
  assert.match(result.html, /Pip is still asleep/);

  assert.deepEqual(store.totals(), { days: 0, steps: 0 });
  assert.equal(store.goal(), DEFAULT_GOAL);
  assert.equal(store.walkerId(), 0);
  assert.equal(store.lastBackup(), null);
  assert.equal(storage.getItem(STORE_KEY), null, "the data should be gone from storage itself");
  assert.equal(storage.getItem("pip-steps:theme"), "night", "the theme belongs to the device");

  act(store, "steps", { steps: "42" });
  assert.deepEqual(store.totals(), { days: 1, steps: 42 }, "the app keeps working afterwards");
});

test("a zero-step day leaves nothing behind", () => {
  const storage = fakeStorage();
  const store = createStore(storage);
  store.setSteps(DAY, 100);
  store.setSteps(DAY, 0);
  assert.deepEqual(JSON.parse(storage.getItem(STORE_KEY)).steps, {});
});

test("the calendar", () => {
  const first = utcDate(2024, 1, 1); // a leap February starting on a Thursday
  const today = utcDate(2024, 1, 20);
  const got = buildMonth(first, today, { 1: 9000, 2: 3215, 3: 0, 19: 12451 }, 8000, walkers[0]).calendar;
  assert.equal(got.length, 29);
  assert.equal(got[0].start, 4);
  got.slice(1).forEach((d) => assert.equal(d.start, 0));

  const checks = [
    [1, "9,000", "Thu 1 Feb: 9,000 steps, goal reached", true, false, false],
    [2, "3,215", "Fri 2 Feb: 3,215 steps", false, false, false],
    [3, "", "Sat 3 Feb: no steps logged", false, false, false],
    [4, "", "Sun 4 Feb: no steps logged", false, false, false],
    [19, "12.5K", "Mon 19 Feb: 12,451 steps, goal reached", true, false, false],
    [20, "", "Tue 20 Feb: no steps logged", false, true, false],
    [21, "", "Wed 21 Feb", false, false, true],
    [29, "", "Thu 29 Feb", false, false, true],
  ];
  for (const [day, steps, label, reached, isToday, future] of checks) {
    const d = got[day - 1];
    assert.deepEqual([d.day, d.steps, d.label, d.reached, d.today, d.future], [day, steps, label, reached, isToday, future]);
  }

  const starts = [[utcDate(2024, 0, 1), 1], [utcDate(2024, 8, 1), 7], [utcDate(2024, 5, 1), 6]];
  for (const [date, want] of starts) {
    assert.equal(buildMonth(date, today, {}, 8000, walkers[0]).calendar[0].start, want);
  }
  assert.equal(buildYear(first, today, {}, walkers[0]).calendar, null);
});

test("the calendar on the page", () => {
  const store = newStore();
  store.setSteps("2024-02-05", 9000);
  const body = show(store, "#/month/2024-02");
  for (const want of ["Your calendar", "grid-column-start:4", 'aria-label="Mon 5 Feb: 9,000 steps, goal reached"', 'aria-label="Tue 6 Feb: no steps logged"']) {
    assert.ok(body.includes(want), `month page missing ${want}`);
  }
  const empty = show(store, "#/month/2020-06");
  assert.ok(empty.includes("No steps logged in"));
  assert.ok(empty.includes('href="#/day/2020-06-15"'), "an empty month should show its calendar");
  assert.ok(!show(store, "#/year/2024").includes("Your calendar"));
});

test("the calendar's month arrows", () => {
  const store = newStore();
  const calendarOf = (hash) => show(store, hash).split('id="calendar-heading"')[1];

  const past = calendarOf("#/month/2024-02");
  for (const want of ['href="#/month/2024-01"', 'href="#/month/2024-03"', "Feb 2024", 'data-keep-scroll="#calendar-heading"']) {
    assert.ok(past.includes(want), `past month's calendar missing ${want}`);
  }
  assert.ok(calendarOf("#/month/2020-06").includes('href="#/month/2020-05"'), "empty months still link back");

  const current = calendarOf("#/month/2024-03");
  assert.ok(!current.includes('aria-label="Next month"'), "no next month from the current one");
  assert.ok(current.includes('aria-label="Previous month"'));
});

test("months with nothing logged are tall enough to keep the arrows still", () => {
  const store = newStore();
  assert.match(show(store, "#/month/2020-06"), /<section class="mt-5 min-h-dvh"/);
  store.setSteps("2024-02-05", 9000);
  assert.doesNotMatch(show(store, "#/month/2024-02"), /min-h-dvh/);
});

test("short step counts", () => {
  const cases = {
    1: "1", 999: "999", 8391: "8,391", 9999: "9,999", 10000: "10K", 12451: "12.5K",
    12000: "12K", 99949: "99.9K", 99950: "100K", 100000: "100K", 199600: "200K", 200000: "200K",
  };
  for (const [n, want] of Object.entries(cases)) assert.equal(shortSteps(Number(n)), want);
});

test("future days can't be opened, and bad addresses are explained", () => {
  const store = newStore();
  assert.match(show(store, `#/day/${dayKey(addDays(TODAY, 3))}`), /That day hasn&#39;t happened yet/);
  assert.match(show(store, `#/day/${dayKey(TODAY)}`), /Your steps today/);
  assert.match(show(store, "#/day/2024-02-30"), /We can&#39;t find that day/);
  assert.match(show(store, "#/month/2024-13"), /We can&#39;t find that month/);
  assert.match(show(store, "#/year/abcd"), /We can&#39;t find that year/);
  assert.match(show(store, "#/nonsense"), /We can&#39;t find that page/);
  assert.match(show(store, ""), /Your steps today/);
  assert.match(show(store, "#/"), /Your steps today/);
});

test("month and year totals", () => {
  const store = newStore();
  store.setSteps("2024-02-29", 10000); // leap day, the last bar of the month
  store.setSteps("2024-02-01", 2000);
  store.setSteps("2024-03-15", 5000);
  store.setSteps("2023-02-10", 9999); // another year, must stay out

  const month = show(store, "#/month/2024-02");
  for (const want of ["12,000", "Thu 29 Feb", "reached your goal on 1 of the 2 days", "Best day: Thu 29 Feb"]) {
    assert.ok(month.includes(want), `month page missing ${want}`);
  }
  assert.equal(month.split('aria-label="Thu 29 Feb: 10,000 steps"').length - 1, 1);

  const year = show(store, "#/year/2024");
  for (const want of ["17,000", "Best month: February, with 12,000 steps", "5,666 steps a day, across the 3 days"]) {
    assert.ok(year.includes(want), `year page missing ${want}`);
  }
});

test("empty periods invite logging", () => {
  for (const hash of ["#/month/2020-06", "#/year/2020"]) {
    const body = show(newStore(), hash);
    assert.ok(body.includes("No steps logged in") && body.includes("Log today's steps"), hash);
  }
});

test("comparisons", () => {
  const cases = [
    [50, ""], [100, "one Olympic pool"], [200, "one football pitch"], [500, "one Eiffel Tower"],
    [2000, "the height of the Burj Khalifa"], [5000, "the length of the Golden Gate Bridge"],
    [8000, "the length of the Golden Gate Bridge 2 times"], [12000, "the height of Everest"],
    [50000, "the height of Everest 4 times"], [120000, "2 marathons"], [600000, "the length of the Grand Canyon"],
    [2400000, "the length of the Grand Canyon 4 times"], [6000000, "the length of Route 66"],
  ];
  for (const [steps, want] of cases) assert.equal(compare(steps)?.text ?? "", want, `${steps} steps`);
});

test("the day shows more facts", () => {
  const facts = (steps) => buildDay(TODAY, TODAY, steps, 8000, walkers[0]).moreFacts.map((f) => f.text);
  assert.deepEqual(facts(50), []);
  assert.deepEqual(facts(100), []);
  assert.deepEqual(facts(500), ["3 football pitches end to end", "7 Olympic pools end to end"]);
  assert.deepEqual(facts(2933), ["6 Eiffel Towers end to end", "20 football pitches end to end"]);
});

test("every landmark has a drawing", () => {
  for (const art of landmarkArt) assert.ok(landmark(art), `${art} has no drawing`);
});

test("axis maximums and commas", () => {
  const axes = { 0: 1000, 7: 8, 800: 800, 8000: 8000, 8001: 10000, 14210: 15000, 240000: 250000, 1000: 1000 };
  for (const [n, want] of Object.entries(axes)) assert.equal(niceCeil(Number(n)), want, `niceCeil(${n})`);
  const numbers = { 0: "0", 999: "999", 1000: "1,000", 1234567: "1,234,567" };
  for (const [n, want] of Object.entries(numbers)) assert.equal(commas(Number(n)), want);
});

test("reading numbers and dates", () => {
  assert.equal(parseCount(" 1,234 ", 0, 5000), 1234);
  assert.equal(parseCount("1e3", 0, 5000), null);
  assert.equal(parseCount(undefined, 0, 5000), null);
  assert.equal(parseDay("2024-02-29") && dayKey(parseDay("2024-02-29")), "2024-02-29");
  assert.equal(parseDay("2023-02-29"), null);
  assert.equal(parseDay("2024-2-9"), null);
});

test("backups survive a round trip, and restore replaces everything", () => {
  const store = newStore();
  store.setSteps("2024-03-10", 9000);
  store.setSteps("2024-03-11", 1000);
  store.setGoal(5000);
  store.setWalkerId(3);
  const backup = parseBackup(store.exportBackup(new Date("2024-03-20T10:00:00Z")));
  assert.equal(backup.days, 2);
  assert.equal(backup.totalSteps, 10000);

  const other = newStore();
  other.setSteps("2020-01-01", 7);
  other.restore(backup);
  assert.equal(other.steps("2020-01-01"), 0, "restoring replaces what was there");
  assert.equal(other.steps("2024-03-10"), 9000);
  assert.equal(other.goal(), 5000);
  assert.equal(other.walkerId(), 3);
});

test("backups keep medal designs", () => {
  const store = newStore();
  act(store, "steps", { steps: "12000" });
  const seeds = store.medalSeeds();
  assert.ok(Object.keys(seeds).length > 0);
  const other = newStore();
  other.restore(parseBackup(store.exportBackup(new Date())));
  assert.deepEqual(other.medalSeeds(), seeds);
});

test("medals saved before design styles keep working", () => {
  const backup = JSON.stringify({ app: "pip-steps", version: 1, steps: { "2024-03-10": 12000 }, medals: { "day-5k": 123456 } });
  const store = newStore();
  store.restore(parseBackup(backup));
  assert.equal(store.medalSeeds()["day-5k"], 123456);
  const html = show(store, "#/medals");
  assert.match(html, /aria-label="Pearl octagon medal with a compass"/, "a style 1 medal keeps its look");
});

test("bad backups are refused whole", () => {
  const backup = (fields) => JSON.stringify({ app: "pip-steps", version: 1, steps: {}, ...fields });
  const refused = [
    ["not json", /isn't a Pip Steps backup/],
    [JSON.stringify({ hello: "world" }), /isn't a Pip Steps backup/],
    ["null", /isn't a Pip Steps backup/],
    [backup({ version: 4 }), /newer version/],
    [backup({ steps: { "2024-02-30": 5 } }), /damaged/],
    [backup({ steps: { "2024-03-10": -5 } }), /damaged/],
    [backup({ steps: { "2024-03-10": 1.5 } }), /damaged/],
    [backup({ steps: { "2024-03-10": 200001 } }), /damaged/],
    [backup({ steps: { "2024-03-10": 5, __proto__x: 1 } }), /damaged/],
    [backup({ steps: [] }), /damaged/],
    [backup({ goal: 5 }), /damaged/],
    [backup({ walker: "pip" }), /damaged/],
    [backup({ medals: [] }), /damaged/],
    [backup({ medals: { "day-5k": -1 } }), /damaged/],
    [backup({ medals: { "day-5k": 2 ** 32 } }), /damaged/],
    [backup({ medals: { "Bad Id": 5 } }), /damaged/],
    [backup({ medals: { "day-5k": { seed: 5 } } }), /damaged/],
    [backup({ medals: { "day-5k": { seed: 5, style: 1 } } }), /damaged/],
    [backup({ medals: { "day-5k": { seed: 5, style: STYLE + 1 } } }), /damaged/],
    [backup({ medals: { "day-5k": { seed: 5, style: 2, extra: 1 } } }), /damaged/],
  ];
  for (const [text, message] of refused) assert.throws(() => parseBackup(text), message, text);
});

test("the backup screen", () => {
  const store = newStore();
  assert.match(show(store, "#/backup"), /You haven&#39;t saved a backup yet/);
  assert.match(show(store, "#/backup", { importError: "That file is no good." }), /role="alert"[^>]*>That file is no good\./);

  store.noteBackup(new Date("2024-03-20T12:00:00Z"));
  assert.match(show(store, "#/backup"), /Your last backup was on 20 Mar 2024/);

  const pending = { days: 3, totalSteps: 12000 };
  const empty = show(newStore(), "#/backup", { pending });
  assert.match(empty, /3 days of steps/);
  assert.doesNotMatch(empty, /It replaces/, "nothing to warn about on an empty device");

  store.setSteps(DAY, 500);
  assert.match(show(store, "#/backup", { pending }), /It replaces the <b>1 day of steps<\/b>/);
});

test("damaged saved data is set aside, not overwritten", () => {
  const storage = fakeStorage({ [STORE_KEY]: "{not json" });
  const store = createStore(storage);
  assert.equal(store.steps(DAY), 0);
  assert.ok(store.wasDamaged());
  assert.equal(storage.getItem("pip-steps:damaged"), "{not json");
  store.setSteps(DAY, 10);
  assert.equal(store.steps(DAY), 10, "the app keeps working");
  assert.equal(storage.getItem("pip-steps:damaged"), "{not json", "the copy survives the next save");
});

test("a refused write reaches the caller", () => {
  const storage = fakeStorage();
  storage.setItem = () => { throw new Error("full"); };
  assert.throws(() => submit(createStore(storage), "steps", { steps: "5" }, DAY), /full/);
});

test("the theme toggle stays outside the swapped screens", () => {
  const index = readFileSync(new URL("../docs/index.html", import.meta.url), "utf8");
  assert.equal(index.split('id="theme-toggle"').length - 1, 1);
  assert.ok(!show(newStore(), "#/").includes('id="theme-toggle"'));
});

test("every published file works offline", () => {
  const root = new URL("../docs/", import.meta.url).pathname;
  const walk = (dir) => readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [relative(root, full)];
  });
  const sw = readFileSync(join(root, "sw.js"), "utf8");
  const listed = [...sw.match(/const PRECACHE = \[([\s\S]*?)\];/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  // index.html is cached as "./", and the service worker itself never goes in the cache.
  const files = walk(root).filter((f) => f !== "index.html" && f !== "sw.js" && !f.endsWith(".DS_Store"));
  assert.deepEqual(listed.filter((f) => f !== "./").sort(), files.sort());
});

test("nothing personal or absolute slips into the published files", () => {
  const root = new URL("../docs/", import.meta.url).pathname;
  for (const file of ["index.html", "manifest.webmanifest", "sw.js"]) {
    const text = readFileSync(join(root, file), "utf8");
    assert.doesNotMatch(text, /(href|src)="\/[^/]/, `${file} has a path that breaks in a subfolder`);
  }
  assert.deepEqual(readdirSync(root).filter((f) => f.endsWith(".db") || f.includes("backup")), []);
});

// A seeded stand-in for Math.random, so medal tests can be repeated exactly.
function seededRandom(seed = 1) {
  let x = seed;
  return () => {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    return x / 2 ** 32;
  };
}

test("achievements follow the logged steps", () => {
  const steps = { "2024-03-01": 9000, "2024-03-02": 8000, "2024-03-03": 12000, "2024-03-05": 8500, "2024-03-06": 3000 };
  const p = progress(steps, 8000);
  assert.equal(p["days-1"].earnedOn, "2024-03-01");
  assert.equal(p["goal-1"].earnedOn, "2024-03-01");
  assert.equal(p["goal-3"].earnedOn, "2024-03-03");
  assert.equal(p["goal-7"].earnedOn, null);
  assert.equal(p["goal-7"].value, 3, "the gap on the 4th ends the run");
  assert.equal(p["day-10k"].earnedOn, "2024-03-03");
  assert.equal(p["day-20k"].value, 12000);
  assert.equal(p["total-100k"].value, 40500);
  assert.equal(p["days-10"].value, 5);
  assert.equal(p["goals-5"].value, 4, "goal days count without needing a run");
  assert.equal(p["goals-5"].earnedOn, null);
  assert.equal(p["goal-2"].earnedOn, "2024-03-02");
  assert.equal(p["days-3"].earnedOn, "2024-03-03");
  assert.equal(p["total-25k"].earnedOn, "2024-03-03");
  assert.ok(achievements.every((a) => [1, 2, 3, 4].includes(a.tier)), "every achievement has a tier");

  assert.equal(progress({ "2024-03-01": 9000, "2024-03-02": 9000 }, 10000)["goal-1"].earnedOn, null, "streaks use the current goal");
  assert.equal(progress({ "2024-01-31": 60000 }, 8000)["day-marathon"].earnedOn, "2024-01-31");
  assert.equal(new Set(achievements.map((a) => a.id)).size, achievements.length, "achievement ids must be unique");
});

test("earning medals", () => {
  const store = createStore(fakeStorage(), seededRandom());
  const first = act(store, "steps", { steps: "10500" });
  assert.deepEqual(first.opts.newMedals.sort(), ["day-10k", "day-1k", "day-2500", "day-5k", "day-7500", "days-1", "goal-1", "total-10k"]);
  assert.match(first.html, /You earned 8 medals!/);
  assert.match(first.html, /And 5 more\./);
  assert.ok(Object.values(store.medalSeeds()).every((m) => m.style === STYLE), "new medals use the newest style");
  assert.match(first.html, /href="#\/medals"/);
  const seeds = { ...store.medalSeeds() };

  const again = act(store, "add", { steps: "100" });
  assert.deepEqual(again.opts.newMedals, [], "a medal is only new once");
  assert.doesNotMatch(again.html, /You earned/);

  act(store, "steps", { steps: "100" });
  const back = act(store, "steps", { steps: "10500" });
  assert.deepEqual(back.opts.newMedals, [], "earning a medal back isn't new");
  assert.deepEqual(store.medalSeeds(), seeds, "a medal keeps its design for good");

  const lowered = act(store, "goal", { goal: "100" }, "2024-03-11");
  assert.deepEqual(lowered.opts.newMedals, []);
});

test("the medals screen", () => {
  const store = createStore(fakeStorage(), seededRandom(7));
  const empty = show(store, "#/medals");
  assert.match(empty, new RegExp(`of ${achievements.length} earned`));
  assert.match(empty, /Almost there/);
  assert.match(empty, />0</);
  assert.match(empty, /aria-current="page"[^>]*>[\s\S]*?Medals/);

  act(store, "steps", { steps: "6000" });
  const page = show(store, "#/medals");
  assert.match(page, /Earned 10 Mar 2024/);
  assert.match(page, /Latest: /);
  assert.match(page, /Best day: 6,000 of 7,500/);
  assert.match(page, /Almost there[\s\S]*Steady stride[\s\S]*Best day: 6,000 of 7,500/, "the closest medal comes first");
  assert.match(page, /3 of 9/, "each group counts its medals");
  assert.match(page, /role="img" aria-label="[A-Z][a-z ]+ medal with /);
});

test("every medal looks different", () => {
  const store = createStore(fakeStorage(), seededRandom(3));
  for (let i = 0; i < 120; i++) store.setSteps(dayKey(addDays(utcDate(2024, 0, 1), i)), 60000);
  act(store, "add", { steps: "1" }, "2024-05-01");
  const saved = Object.values(store.medalSeeds());
  assert.ok(saved.length >= 30);
  const looks = saved.map((m) => savedDesign(m).signature);
  assert.equal(new Set(looks).size, looks.length);

  // Even a random source that keeps suggesting a taken look gets moved on, and new medals
  // steer clear of old style 1 looks too.
  const taken = [{ seed: 5, style: STYLE }, 7];
  let calls = 0;
  const after = seededRandom(9);
  const stuck = () => (calls++ < 5 ? (calls % 2 ? 5 : 7) / 2 ** 32 : after());
  const fresh = savedDesign(newMedal(taken, stuck)).signature;
  assert.ok(![medalDesign(5).signature, medalDesign(7, 1).signature].includes(fresh));
});

test("medal designs are the same every time, and every part has a drawing", () => {
  assert.deepEqual(medalDesign(123456), medalDesign(123456));
  assert.notDeepEqual(medalDesign(1), medalDesign(2));
  assert.deepEqual(SHAPES.map((s) => s.key).sort(), [...medalShapeKeys].sort());
  assert.deepEqual(EMBLEMS.map((e) => e.key).sort(), [...medalEmblemKeys].sort());

  // Every new part gets drawn without throwing, at every tier.
  for (let seed = 0; seed < 400; seed++) {
    for (const tier of [1, 2, 3, 4]) assert.ok(String(medalArt(medalDesign(seed), tier)).includes("<"));
  }
  const used = (key) => new Set(Array.from({ length: 2000 }, (_, s) => medalDesign(s)[key]));
  assert.equal(used("shape").size, SHAPES.length);
  assert.equal(used("emblem").size, EMBLEMS.length);
  assert.equal(used("ring").size, RINGS.length);
  assert.equal(used("pattern").size, PATTERNS.length);
  assert.equal(new Set(Array.from({ length: 2000 }, (_, s) => medalDesign(s).ribbon.style)).size, RIBBONS.length);
});

test("style 1 medals look the same as when they were earned", () => {
  // Written down before style 2 existed. If these change, someone's medals changed.
  const pinned = [
    [0, "hexagon/Gold/mountain stripe dotted dots"],
    [1, "burst/Gold/heart halves dotted dots"],
    [7, "circle/Gold/compass twin dashed rays"],
    [123456, "octagon/Pearl/compass twin dashed dots"],
    [2863311530, "hexagon/Rose gold/heart twin none dots"],
    [4294967295, "diamond/Bronze/crown halves dotted rings"],
  ];
  for (const [seed, look] of pinned) {
    const d = medalDesign(seed, 1);
    assert.equal(`${d.signature} ${d.ribbon.style} ${d.ring} ${d.pattern}`, look);
    assert.equal(savedDesign(seed).signature, d.signature);
  }
});

test("the next medal is the one that takes the fewest steps today", () => {
  const today = "2024-03-20";
  assert.deepEqual(
    [nextMedal({}, 8000, today).name, nextMedal({}, 8000, today).text],
    ["First steps", "Log any steps today to earn"],
  );
  assert.equal(nextMedal({ [today]: 800 }, 8000, today).name, "Off the couch");
  assert.equal(nextMedal({ [today]: 800 }, 8000, today).more, 200);
  assert.equal(nextMedal({ [today]: 800 }, 8000, today).text, "200 more steps today earns");

  // With yesterday at the goal, reaching it today makes a 2 day run, which is closer than
  // 7,500 steps. Once today is at the goal that run is earned, so 7,500 is next.
  const run = { "2024-03-01": 1000, "2024-03-02": 1000, "2024-03-19": 5500 };
  const short = nextMedal({ ...run, [today]: 4900 }, 5000, today);
  assert.deepEqual([short.name, short.more], ["Back for more", 100]);
  assert.equal(nextMedal({ ...run, [today]: 7400 }, 5000, today).name, "Steady stride");

  const store = newStore();
  assert.match(show(store, "#/"), /Next medal[\s\S]*Log any steps today to earn/);
  assert.doesNotMatch(show(store, `#/day/${DAY}`), /Next medal/, "only today points to the next medal");
});

// TODAY is Wednesday 20 March 2024, so its week runs from Monday the 18th.
const bells = (store, date = "2024-03-20") => `#/bells/day/${date}`;
function train(store, date, minutes = "") {
  const result = submit(store, "session", { minutes }, date);
  return { ...result, html: show(store, bells(store, date), result.opts) };
}

test("weeks start on Monday, and minutes read naturally", () => {
  assert.equal(dayKey(weekStart(parseDay("2024-03-20"))), "2024-03-18");
  assert.equal(dayKey(weekStart(parseDay("2024-03-18"))), "2024-03-18");
  assert.equal(dayKey(weekStart(parseDay("2024-03-24"))), "2024-03-18", "Sunday ends the week");
  assert.equal(minutesText(45), "45 min");
  assert.equal(minutesText(60), "1 hr");
  assert.equal(minutesText(90), "1 hr 30 min");
});

test("logging kettlebell sessions", () => {
  const store = newStore();
  const first = show(store, "#/bells");
  assert.match(first, /0<span[^>]*> of 4<\/span>/);
  assert.match(first, /4 more sessions to hit this week&#39;s target/);
  assert.match(first, /aria-current="page"[^>]*>[\s\S]*?Bells/);

  assert.match(train(store, "2024-03-18", "30").html, /3 more sessions/);
  assert.equal(store.session("2024-03-18"), 30);

  // A blank box still logs the day, with the time left out.
  train(store, "2024-03-19");
  assert.equal(store.session("2024-03-19"), 0);
  assert.match(show(store, bells(store, "2024-03-19")), /aria-label="Tue 19 Mar: trained"/);

  // Sunday the 17th is last week, so it doesn't count towards this one.
  train(store, "2024-03-17", "25");
  assert.match(show(store, "#/bells"), /2 more sessions/);

  train(store, "2024-03-18", "35");
  assert.equal(store.session("2024-03-18"), 35, "saving again updates the session");
  assert.match(show(store, "#/bells"), /2 more sessions/, "and doesn't add another");
  assert.match(show(store, "#/bells"), /3 sessions in all, 1 hr of training/);
});

test("hitting the weekly target", () => {
  const store = newStore();
  submit(store, "weekly-goal", { goal: "3" }, "2024-03-20");
  assert.equal(store.weeklyGoal(), 3);
  train(store, "2024-03-18", "20");
  assert.equal(train(store, "2024-03-19", "20").toast, "");
  const hit = train(store, "2024-03-20", "20");
  assert.equal(hit.toast, "That's your weekly target hit!");
  assert.match(hit.html, /Weekly target hit\. Nice work\./);
  assert.equal(train(store, "2024-03-20", "25").toast, "", "it only says so once");

  // Last week at the target too makes a run of two.
  for (const day of ["2024-03-11", "2024-03-13", "2024-03-15"]) train(store, day, "30");
  assert.match(show(store, "#/bells"), /2 weeks in a row at your target/);
  assert.match(show(store, bells(store, "2024-03-12")), /3<span[^>]*> of 3<\/span>[\s\S]*sessions that week/);
});

test("this week doesn't break the run before it's over", () => {
  const store = newStore();
  submit(store, "weekly-goal", { goal: "2" }, "2024-03-20");
  for (const day of ["2024-03-04", "2024-03-05", "2024-03-11", "2024-03-12"]) train(store, day);
  assert.match(show(store, "#/bells"), /2 weeks in a row/, "this week has nothing yet, but it's not over");
});

test("bad minutes keep the input and explain, and sessions can be removed", () => {
  const store = newStore();
  for (const bad of ["abc", "-5", "1.5", "601"]) {
    const { html } = train(store, "2024-03-20", bad);
    assert.match(html, /role="alert"/, `"${bad}" should be refused`);
    assert.match(html, /aria-invalid="true"/);
    assert.equal(store.session("2024-03-20"), null);
  }
  train(store, "2024-03-20", "30");
  assert.match(show(store, "#/bells"), /Remove today&#39;s session/);
  submit(store, "remove-session", {}, "2024-03-20");
  assert.equal(store.session("2024-03-20"), null);
  assert.doesNotMatch(show(store, "#/bells"), /Remove today/);
});

test("the weekly target stays from 1 to 7", () => {
  const store = newStore();
  for (const bad of ["0", "8", "x"]) {
    submit(store, "weekly-goal", { goal: bad }, "2024-03-20");
    assert.equal(store.weeklyGoal(), 4);
  }
  submit(store, "weekly-goal", { goal: "5" }, "2024-03-20");
  assert.match(show(store, "#/bells"), /5 sessions a week/);
});

test("kettlebell days in the future or that don't exist can't be opened", () => {
  const store = newStore();
  assert.match(show(store, "#/bells/day/2024-03-21"), /That day hasn&#39;t happened yet/);
  assert.match(show(store, "#/bells/day/2024-02-30"), /We can&#39;t find that day/);
  assert.match(show(store, "#/bells/day/2024-03-19"), /Next day/);
  assert.doesNotMatch(show(store, "#/bells"), /Next day/);
});

test("kettlebell medals", () => {
  const sessions = { "2024-03-04": 30, "2024-03-05": 30, "2024-03-06": 0, "2024-03-07": 30, "2024-03-11": 30, "2024-03-12": 30 };
  const p = progress({}, 8000, { sessions, goal: 4 });
  assert.equal(p["kb-sessions-1"].earnedOn, "2024-03-04");
  assert.equal(p["kb-sessions-5"].earnedOn, "2024-03-11");
  assert.equal(p["kb-weeks-1"].earnedOn, "2024-03-07", "the fourth session of the week earns it");
  assert.equal(p["kb-weeks-2"].earnedOn, null);
  assert.equal(p["kb-minutes-60"].earnedOn, "2024-03-05");
  assert.equal(p["kb-minutes-300"].value, 150);
  assert.equal(progress({}, 8000, { sessions, goal: 2 })["kb-weeks-2"].earnedOn, "2024-03-12", "weeks use the current target");

  const store = createStore(fakeStorage(), seededRandom(3));
  const first = train(store, "2024-03-20", "60");
  assert.deepEqual(first.opts.newMedals.sort(), ["kb-minutes-60", "kb-sessions-1"]);
  assert.match(first.html, /You earned 2 medals!/);
  const medals = show(store, "#/medals");
  assert.match(medals, /Kettlebell sessions/);
  assert.match(medals, /1 hr of 5 hr/);
  assert.equal(nextMedal({}, 8000, "2024-03-20").id.startsWith("kb-"), false, "the Day screen only points to step medals");
});

test("backups keep kettlebell sessions, and older backups still restore", () => {
  const store = newStore();
  store.setSession("2024-03-18", 30);
  store.setSession("2024-03-19", 0);
  store.setWeeklyGoal(5);
  const backup = parseBackup(store.exportBackup(new Date()));
  assert.equal(backup.sessions, 2);
  const other = newStore();
  other.restore(backup);
  assert.deepEqual(other.allSessions(), { "2024-03-18": 30, "2024-03-19": 0 });
  assert.equal(other.weeklyGoal(), 5);
  assert.match(show(other, "#/backup", { pending: backup }), /2 kettlebell sessions/);

  const old = parseBackup(JSON.stringify({ app: "pip-steps", version: 2, steps: { "2024-03-10": 500 }, medals: {} }));
  assert.deepEqual(old.kettlebell, {});
  assert.equal(old.weeklyGoal, 4);

  for (const bad of [{ kettlebell: [] }, { kettlebell: { "2024-02-30": 10 } }, { kettlebell: { "2024-03-10": 601 } }, { weeklyGoal: 8 }]) {
    const text = JSON.stringify({ app: "pip-steps", version: 3, steps: {}, ...bad });
    assert.throws(() => parseBackup(text), /damaged/, JSON.stringify(bad));
  }
});

test("clearing all data includes kettlebell sessions", () => {
  const store = newStore();
  store.setSession("2024-03-18", 30);
  assert.match(show(store, "#/clear"), /1 kettlebell session/);
  submit(store, "clear", {});
  assert.deepEqual(store.allSessions(), {});
  assert.match(show(store, "#/clear"), /You have nothing logged/);
});
