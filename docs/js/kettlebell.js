// Kettlebell training: which days had a session, and how each week did against the weekly
// target. Nothing here touches the page or storage, so it can all be tested in Node.
import { addDays, dayKey, dayName, fullDay, parseDay, plural, shortDay } from "./views.js";

// A session's minutes are optional. 0 means "trained, but didn't note how long".
export const MAX_MINUTES = 600;
export const DEFAULT_WEEKLY_GOAL = 4;
export const MIN_WEEKLY_GOAL = 1;
export const MAX_WEEKLY_GOAL = 7;

const QUICK_MINUTES = [15, 20, 30, 45];

export const bellsPath = (d) => `#/bells/day/${dayKey(d)}`;

// Weeks start on Monday, like the calendar.
export const weekStart = (d) => addDays(d, -((d.getUTCDay() + 6) % 7));

// minutesText writes a length of time: 45 min, 1 hr 30 min, 5 hr.
export function minutesText(n) {
  const h = Math.trunc(n / 60);
  const m = n % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

// trainingRun goes through the sessions in date order. A week counts once it has goal
// sessions, and runs counts how many such weeks in a row end with each one. onSession is
// told, after each session, the running totals and the run its week is part of so far.
// Like steps, it uses the current target for every week, so changing it changes the past.
export function trainingRun(sessions, goal, onSession = () => {}) {
  const days = Object.keys(sessions).sort();
  const counts = new Map(); // a week's Monday -> sessions in it
  const runs = new Map(); // a week's Monday -> weeks in a row at the target, ending with it
  let minutes = 0;
  let longest = 0;
  days.forEach((day, i) => {
    minutes += sessions[day];
    const week = dayKey(weekStart(parseDay(day)));
    const count = (counts.get(week) ?? 0) + 1;
    counts.set(week, count);
    if (count === goal) {
      const before = dayKey(addDays(parseDay(week), -7));
      runs.set(week, (runs.get(before) ?? 0) + 1);
      longest = Math.max(longest, runs.get(week));
    }
    onSession(day, { sessions: i + 1, minutes, weeks: runs.get(week) ?? 0 });
  });
  return { sessions: days.length, minutes, longest, counts, runs };
}

// currentRun is the weeks in a row at the target, as of today. This week only joins in
// once it's reached the target, but it doesn't break the run before then.
function currentRun(runs, today) {
  const week = weekStart(today);
  return runs.get(dayKey(week)) ?? runs.get(dayKey(addDays(week, -7))) ?? 0;
}

// buildBells is the view for the kettlebell screen, for the day date and the week it's in.
export function buildBells(date, today, sessions, goal, walker, opts = {}) {
  const key = dayKey(date);
  const trained = sessions[key] !== undefined;
  const isToday = date.getTime() === today.getTime();
  const monday = weekStart(date);
  const thisWeek = monday.getTime() === weekStart(today).getTime();

  const week = [];
  let count = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(monday, i);
    const k = dayKey(d);
    const minutes = sessions[k];
    if (minutes !== undefined) count++;
    let label = dayName(d);
    if (minutes !== undefined) label += minutes ? `: trained ${minutesText(minutes)}` : ": trained";
    week.push({
      short: shortDay(d),
      date: d.getUTCDate(),
      href: bellsPath(d),
      trained: minutes !== undefined,
      today: d.getTime() === today.getTime(),
      shown: k === key,
      future: d > today,
      label,
    });
  }

  const run = trainingRun(sessions, goal);
  const met = count >= goal;
  let status;
  if (met && count > goal) status = `${plural(count, "session")}, past the target of ${goal}.`;
  else if (met) status = thisWeek ? "Weekly target hit. Nice work." : "Weekly target hit.";
  else if (thisWeek) status = `${plural(goal - count, "more session")} to hit this week's target.`;
  else status = "The target wasn't reached that week.";

  // Asleep beside the bell, swinging it on a training day, or holding it up once the
  // week is at the target.
  let pose = "rest";
  if (met) pose = "overhead";
  else if (trained) pose = "swing";

  const v = {
    date: key,
    isToday,
    title: isToday ? "Kettlebell" : `Kettlebell, ${dayName(date)} ${key.slice(0, 4)}`,
    heading: isToday ? "Today" : date.getUTCFullYear() === today.getUTCFullYear() ? dayName(date) : fullDay(date),
    prevHref: bellsPath(addDays(date, -1)),
    nextHref: isToday ? "" : bellsPath(addDays(date, 1)),
    trained,
    minutes: trained ? sessions[key] : 0,
    input: opts.input ?? (trained && sessions[key] ? String(sessions[key]) : ""),
    error: opts.error ?? "",
    quickMinutes: QUICK_MINUTES,
    week,
    weekLabel: thisWeek ? "this week" : "that week",
    count,
    goal,
    goals: Array.from({ length: MAX_WEEKLY_GOAL - MIN_WEEKLY_GOAL + 1 }, (_, i) => MIN_WEEKLY_GOAL + i),
    met,
    status,
    streak: currentRun(run.runs, today),
    totalSessions: run.sessions,
    totalMinutes: run.minutes,
    totalText: "",
    walker,
    pose,
    animate: Boolean(opts.animate),
    newMedals: opts.newMedals ?? [],
  };
  if (run.sessions) {
    v.totalText = `${plural(run.sessions, "session")} in all${run.minutes ? `, ${minutesText(run.minutes)} of training` : ""}.`;
  }
  return v;
}

// weekCount is how many sessions the week holding day has.
export function weekCount(sessions, day) {
  const monday = weekStart(parseDay(day));
  let n = 0;
  for (let i = 0; i < 7; i++) if (sessions[dayKey(addDays(monday, i))] !== undefined) n++;
  return n;
}
