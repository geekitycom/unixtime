// Formats and parses Unix timestamps using Day.js-style tokens. Intl supplies the time zone data.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const DEFAULT_FORMAT = 'YYYY-MM-DDTHH:mm:ssZ';

const LOCALIZED = {
  LTS: 'h:mm:ss A',
  LT: 'h:mm A',
  L: 'MM/DD/YYYY',
  LL: 'MMMM D, YYYY',
  LLL: 'MMMM D, YYYY h:mm A',
  LLLL: 'dddd, MMMM D, YYYY h:mm A',
  l: 'M/D/YYYY',
  ll: 'MMM D, YYYY',
  lll: 'MMM D, YYYY h:mm A',
  llll: 'ddd, MMM D, YYYY h:mm A',
};

const pad = (value, length = 2) => String(value).padStart(length, '0');
const hour12 = (d) => d.getUTCHours() % 12 || 12;
const hour24 = (d) => d.getUTCHours() || 24;
const meridiem = (d) => (d.getUTCHours() < 12 ? 'AM' : 'PM');

function ordinal(n) {
  const suffixes = ['th', 'st', 'nd', 'rd'];
  return n + (suffixes[(n - 20) % 10] || suffixes[n] || suffixes[0]);
}

function formatOffset(ms, separator) {
  const minutes = Math.floor(Math.abs(ms) / 60000);
  return (ms < 0 ? '-' : '+') + pad(Math.floor(minutes / 60)) + separator + pad(minutes % 60);
}

function parseOffset(text) {
  if (text === 'Z') return 0;
  const [, sign, hours, minutes = 0, seconds = 0] = text.match(/([+-])(\d\d):?(\d\d)?:?(\d\d)?/);
  return (sign === '-' ? -1000 : 1000) * (hours * 3600 + minutes * 60 + Number(seconds));
}

function parseMonth(text) {
  const index = MONTHS.findIndex((m) => m.slice(0, 3).toLowerCase() === text.slice(0, 3).toLowerCase());
  return index < 0 ? NaN : index + 1;
}

const DIGITS = /\d\d?/y;
const WORD = /[a-z]+/iy;
const OFFSET = /[+-]\d\d:?(?:\d\d)?|Z/y;

const setNumber = (field) => (out, text) => { out[field] = Number(text); };
const setMonth = (out, text) => { out.month = parseMonth(text); };
const setMeridiem = (out, text) => { out.pm = text.toLowerCase() === 'pm'; };
const setOffset = (out, text) => { out.offset = parseOffset(text); };
const ignore = () => {};

// token: [format(wall, ms, timeZone), input pattern, store the matched text].
// `wall` is a Date whose UTC fields hold the local time in the target zone.
const TOKENS = {
  YYYY: [(d) => pad(d.getUTCFullYear(), 4), /\d{4}/y, setNumber('year')],
  YY: [(d) => pad(d.getUTCFullYear(), 4).slice(-2), /\d\d/y,
    (out, text) => { out.year = Number(text) + (text > 68 ? 1900 : 2000); }],
  Q: [(d) => Math.floor(d.getUTCMonth() / 3) + 1, /[1-4]/y,
    (out, text) => { out.month = (text - 1) * 3 + 1; }],
  MMMM: [(d) => MONTHS[d.getUTCMonth()], WORD, setMonth],
  MMM: [(d) => MONTHS[d.getUTCMonth()].slice(0, 3), WORD, setMonth],
  MM: [(d) => pad(d.getUTCMonth() + 1), DIGITS, setNumber('month')],
  M: [(d) => d.getUTCMonth() + 1, DIGITS, setNumber('month')],
  Do: [(d) => ordinal(d.getUTCDate()), /\d\d?[a-z]*/iy, (out, text) => { out.day = parseInt(text, 10); }],
  DD: [(d) => pad(d.getUTCDate()), DIGITS, setNumber('day')],
  D: [(d) => d.getUTCDate(), DIGITS, setNumber('day')],
  dddd: [(d) => WEEKDAYS[d.getUTCDay()], WORD, ignore],
  ddd: [(d) => WEEKDAYS[d.getUTCDay()].slice(0, 3), WORD, ignore],
  dd: [(d) => WEEKDAYS[d.getUTCDay()].slice(0, 2), WORD, ignore],
  d: [(d) => d.getUTCDay(), /\d/y, ignore],
  HH: [(d) => pad(d.getUTCHours()), DIGITS, setNumber('hour')],
  H: [(d) => d.getUTCHours(), DIGITS, setNumber('hour')],
  hh: [(d) => pad(hour12(d)), DIGITS, setNumber('hour')],
  h: [hour12, DIGITS, setNumber('hour')],
  kk: [(d) => pad(hour24(d)), DIGITS, (out, text) => { out.hour = text % 24; }],
  k: [hour24, DIGITS, (out, text) => { out.hour = text % 24; }],
  mm: [(d) => pad(d.getUTCMinutes()), DIGITS, setNumber('minute')],
  m: [(d) => d.getUTCMinutes(), DIGITS, setNumber('minute')],
  ss: [(d) => pad(d.getUTCSeconds()), DIGITS, setNumber('second')],
  s: [(d) => d.getUTCSeconds(), DIGITS, setNumber('second')],
  SSS: [(d) => pad(d.getUTCMilliseconds(), 3), /\d{3}/y, ignore],
  A: [meridiem, /[ap]m/iy, setMeridiem],
  a: [(d) => meridiem(d).toLowerCase(), /[ap]m/iy, setMeridiem],
  ZZ: [(d, ms) => formatOffset(d - ms, ''), OFFSET, setOffset],
  Z: [(d, ms) => formatOffset(d - ms, ':'), OFFSET, setOffset],
  // Zone names are ambiguous (CST is three zones), so parsing uses the selected zone instead.
  zzz: [(d, ms, timeZone) => zoneName(ms, timeZone, 'long'), /\D*/y, ignore],
  z: [(d, ms, timeZone) => zoneName(ms, timeZone, 'short'), /\S*/y, ignore],
  X: [(d, ms) => Math.floor(ms / 1000), /-?\d+/y, (out, text) => { out.ms = text * 1000; }],
  x: [(d, ms) => ms, /-?\d+/y, (out, text) => { out.ms = Number(text); }],
};

const longestFirst = Object.keys(TOKENS).sort((a, b) => b.length - a.length);
const TOKEN_PATTERN = new RegExp(`\\[([^\\]]+)\\]|${longestFirst.join('|')}`, 'g');

const expand = (format) => (format || DEFAULT_FORMAT).replace(
  /\[[^\]]+\]|LTS?|l{1,4}|L{1,4}/g,
  (match) => LOCALIZED[match] || match,
);

const dateTimeFormats = new Map();

function zoneName(ms, timeZone, style) {
  const key = `${timeZone}|${style}`;
  if (!dateTimeFormats.has(key)) {
    dateTimeFormats.set(key, new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: style }));
  }
  return dateTimeFormats.get(key).formatToParts(ms).find((part) => part.type === 'timeZoneName').value;
}

/** Milliseconds to add to UTC to get local time in the zone at that instant. */
function offsetAt(ms, timeZone) {
  const name = zoneName(ms, timeZone, 'longOffset'); // "GMT" or "GMT-05:00"
  return name === 'GMT' ? 0 : parseOffset(name);
}

/** The instant of a local time. A repeated hour takes the first pass; a skipped hour moves forward. */
function fromLocal(local, timeZone) {
  if (Number.isNaN(new Date(local).getTime())) return NaN;
  const DAY = 86400000;
  const before = offsetAt(local - DAY, timeZone);
  const after = offsetAt(local + DAY, timeZone);
  const match = [before, after].find((offset) => offsetAt(local - offset, timeZone) === offset);
  return local - (match ?? before);
}

const wallClock = (ms, timeZone) => new Date(ms + offsetAt(ms, timeZone));

/** Format Unix seconds. Returns 'Invalid Date' when they are not a representable time. */
export function format(unix, formatString, timeZone) {
  const ms = new Date(unix * 1000).getTime();
  if (Number.isNaN(ms)) return 'Invalid Date';
  const wall = wallClock(ms, timeZone);
  return expand(formatString).replace(
    TOKEN_PATTERN,
    (token, literal) => literal ?? TOKENS[token][0](wall, ms, timeZone),
  );
}

/** Parse text to Unix seconds, or NaN when it does not fit the format. */
export function parse(text, formatString, timeZone) {
  const input = text.trim();
  const pattern = expand(formatString);
  const out = {};
  let position = 0;
  let patternPosition = 0;

  // Literals are skipped by length, so 2024/06/10 still fits YYYY-MM-DD.
  for (const match of pattern.matchAll(TOKEN_PATTERN)) {
    const [token, literal] = match;
    position += match.index - patternPosition;
    patternPosition = match.index + token.length;
    if (literal !== undefined) {
      position += literal.length;
      continue;
    }
    const [, tokenInput, store] = TOKENS[token];
    tokenInput.lastIndex = position;
    const found = tokenInput.exec(input);
    if (!found) {
      if (tokenInput.test('')) continue;
      return NaN;
    }
    store(out, found[0]);
    position = tokenInput.lastIndex;
  }

  if (out.ms !== undefined) return Math.floor(out.ms / 1000);

  const today = wallClock(Date.now(), timeZone);
  const { year, month, day, minute = 0, second = 0, offset, pm } = out;
  let { hour = 0 } = out;
  if (pm !== undefined) hour = (hour % 12) + (pm ? 12 : 0);

  const local = Date.UTC(
    year ?? today.getUTCFullYear(),
    month === undefined ? (year === undefined ? today.getUTCMonth() : 0) : month - 1,
    day ?? (year === undefined && month === undefined ? today.getUTCDate() : 1),
    hour, minute, second,
  );
  return Math.floor((offset === undefined ? fromLocal(local, timeZone) : local - offset) / 1000);
}

/** Unix seconds of the most recent local midnight. */
export function startOfDay(unix, timeZone) {
  const wall = wallClock(unix * 1000, timeZone);
  return Math.floor(fromLocal(wall.setUTCHours(0, 0, 0, 0), timeZone) / 1000);
}
