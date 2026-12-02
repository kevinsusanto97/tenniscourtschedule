// Shared by index.html, admin.html and api/schedule.js: turns the pasted schedule text into days and time slots.
var MONTHS = { JANUARI:0, JANUARY:0, FEBRUARI:1, FEBRUARY:1, MARET:2, MARCH:2, APRIL:3, MEI:4, MAY:4, JUNI:5, JUNE:5, JULI:6, JULY:6, AGUSTUS:7, AUGUST:7, SEPTEMBER:8, OKTOBER:9, OCTOBER:9, NOVEMBER:10, DESEMBER:11, DECEMBER:11 };
var MONTH_ABBR = { JAN:0, FEB:1, MAR:2, APR:3, MEI:4, MAY:4, JUN:5, JUL:6, AGU:7, AGS:7, AUG:7, SEP:8, SEPT:8, OKT:9, OCT:9, NOV:10, DES:11, DEC:11 };
var DAY_NAMES = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
var MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];
var HARI = ["MINGGU","SENIN","SELASA","RABU","KAMIS","JUMAT","SABTU"];
var BULAN = ["JANUARI","FEBRUARI","MARET","APRIL","MEI","JUNI","JULI","AGUSTUS","SEPTEMBER","OKTOBER","NOVEMBER","DESEMBER"];
var DAY_INDEX = { MINGGU:0, SENIN:1, SELASA:2, RABU:3, KAMIS:4, JUMAT:5, "JUM'AT":5, SABTU:6,
  SUNDAY:0, MONDAY:1, TUESDAY:2, WEDNESDAY:3, THURSDAY:4, FRIDAY:5, SATURDAY:6 };

function pad(n) { return String(n).padStart(2, "0"); }

function monthIndex(word) {
  var w = word.toUpperCase().replace(/\.$/, "");
  if (w in MONTHS) return MONTHS[w];
  if (w in MONTH_ABBR) return MONTH_ABBR[w];
  return undefined;
}

// A day line: optional weekday, then "30 November 2026", "30 Nov", "30/11/2026" or "30-11-2026".
var DAY_WORD = "(SENIN|SELASA|RABU|KAMIS|JUM'?AT|SABTU|MINGGU|MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY)";
var DAY_TEXT_RE = new RegExp("^(?:" + DAY_WORD + "\\s*,?\\s*)?(\\d{1,2})\\s+([A-Za-z]+\\.?)(?:\\s+(\\d{4}))?\\s*$", "i");
var DAY_NUM_RE = new RegExp("^(?:" + DAY_WORD + "\\s*,?\\s*)?(\\d{1,2})[/.-](\\d{1,2})(?:[/.-](\\d{4}))?\\s*$", "i");
var TIME_RE = /^(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})$/;

// Without a year, pick the one that puts the date closest to today.
function guessYear(month, day, now) {
  var best = now.getFullYear(), bestGap = Infinity;
  [-1, 0, 1].forEach(function (off) {
    var y = now.getFullYear() + off, gap = Math.abs(new Date(y, month, day) - now);
    if (gap < bestGap) { bestGap = gap; best = y; }
  });
  return best;
}

// Returns { days, warnings, issues }.
//   issues: { line, msg, kind } where kind is "error" (must fix), "dayname" (weekday doesn't match the
//   date; "Use the date's weekday" fixes it) or "note" (fine to publish).
//   warnings: the messages of every issue that blocks publishing.
function parseSchedule(text, now) {
  now = now || new Date();
  var days = [], issues = [], cur = null, seen = {};
  function issue(i, msg, kind) { issues.push({ line: i + 1, msg: "Line " + (i + 1) + ": " + msg, kind: kind || "error" }); }

  text.split(/\r?\n/).forEach(function (raw, i) {
    var line = raw.trim().replace(/\s+/g, " "); if (!line) return;

    var m = line.match(DAY_TEXT_RE), dayWord, dd, mm, yyyy;
    if (m) {
      mm = monthIndex(m[3]);
      if (mm === undefined) { if (cur || days.length) issue(i, "unknown month \"" + m[3] + "\""); cur = null; return; }
      dayWord = m[1]; dd = +m[2]; yyyy = m[4] ? +m[4] : null;
    } else if ((m = line.match(DAY_NUM_RE))) {
      dayWord = m[1]; dd = +m[2]; mm = +m[3] - 1; yyyy = m[4] ? +m[4] : null;
      if (mm < 0 || mm > 11) { issue(i, "month " + m[3] + " doesn't exist"); cur = null; return; }
    }
    if (m) {
      if (yyyy === null) yyyy = guessYear(mm, dd, now);
      var date = new Date(yyyy, mm, dd);
      if (date.getMonth() !== mm || dd < 1) { issue(i, dd + " " + MONTH_NAMES[mm] + " " + yyyy + " doesn't exist"); cur = null; return; }
      var key = yyyy + "-" + mm + "-" + dd;
      if (seen[key]) { issue(i, fmtLong(date) + " is listed twice (also line " + seen[key] + ")"); cur = null; return; }
      seen[key] = i + 1;
      cur = { date: date, slots: [], line: i + 1, typedDay: dayWord ? dayWord.toUpperCase() : null };
      if (dayWord && DAY_INDEX[cur.typedDay.replace("JUM'AT", "JUMAT")] !== date.getDay())
        issue(i, dd + " " + MONTH_NAMES[mm] + " " + yyyy + " is a " + DAY_NAMES[date.getDay()] + ", not " + dayWord.toUpperCase(), "dayname");
      if (!m[4]) issue(i, "no year given, using " + yyyy, "note");
      days.push(cur); return;
    }

    var t = line.match(TIME_RE);
    if (t) {
      if (!cur) { if (days.length) issue(i, "time without a valid day above it"); return; } // before the first day: a greeting or heading
      var h1 = +t[1], m1 = +t[2], h2 = +t[3], m2 = +t[4];
      if (h1 > 24 || h2 > 24 || m1 > 59 || m2 > 59) { issue(i, "\"" + line + "\" isn't a valid time"); return; }
      var s = { start: h1 + m1 / 60, end: h2 + m2 / 60, label: pad(h1) + ":" + t[2], endLabel: pad(h2) + ":" + t[4] };
      if (s.end <= s.start) { issue(i, "end time is not after start time (" + line + ")"); return; }
      if (cur.slots.some(function (x) { return x.start === s.start && x.end === s.end; })) { issue(i, s.label + "–" + s.endLabel + " is listed twice"); return; }
      cur.slots.push(s); return;
    }
    if (days.length) issue(i, "not recognised (\"" + line + "\")");
  });

  days.forEach(function (d) { d.slots.sort(function (a, b) { return a.start - b.start; }); });
  days.sort(function (a, b) { return a.date - b.date; });
  var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (days.length && days[days.length - 1].date < today) issues.push({ line: 0, msg: "Every date in this schedule is in the past.", kind: "note" });

  return {
    days: days,
    issues: issues,
    warnings: issues.filter(function (x) { return x.kind !== "note"; }).map(function (x) { return x.msg; }),
  };
}

function fmtLong(d) { return DAY_NAMES[d.getDay()] + " " + d.getDate() + " " + MONTH_NAMES[d.getMonth()] + " " + d.getFullYear(); }

// Clean, consistent text: "SENIN, 30 NOVEMBER 2026" day lines (weekday taken from the date), "HH:MM - HH:MM"
// time lines, days in date order. Lines that aren't days or times are dropped.
function normalizeSchedule(text, now) {
  return parseSchedule(text, now).days.map(function (d) {
    return [HARI[d.date.getDay()] + ", " + d.date.getDate() + " " + BULAN[d.date.getMonth()] + " " + d.date.getFullYear()]
      .concat(d.slots.map(function (s) { return s.label + " - " + s.endLabel; })).join("\n");
  }).join("\n") + "\n";
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { parseSchedule: parseSchedule, normalizeSchedule: normalizeSchedule, DAY_NAMES: DAY_NAMES, MONTH_NAMES: MONTH_NAMES };
}
