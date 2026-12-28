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

const MONTH_NAMES = MONTHS.flatMap((month) => [month, month.slice(0, 3)]).concat('Sept').join('|');

// Global patterns find the next match and are required. Sticky patterns match only at the current
// position and are optional, because the text they cover does not affect the result.
const DIGITS = /\d\d?/g;
const MONTH = new RegExp(`(?<![a-z])(?:${MONTH_NAMES})(?![a-z])`, 'gi');
const MERIDIEM = /(?<![a-z])[ap]m(?![a-z])/gi;
const OFFSET = /[+-]\d\d(?::?\d\d)?|(?<![A-Za-z])Z(?![A-Za-z])/g;
const WEEKDAY = /[^a-z\d]*[a-z]+/iy;
const ZONE = /[^a-z\d]*(?:(?:GMT|UTC)[+-]\d\d?(?::?\d\d){0,2}|[a-z]+)/iy;

const setNumber = (field) => (out, text) => { out[field] = Number(text); };
const setMonth = (out, text) => {
  out.month = MONTHS.findIndex((month) => month.slice(0, 3).toLowerCase() === text.slice(0, 3).toLowerCase()) + 1;
};
const setMeridiem = (out, text) => { out.pm = text.toLowerCase() === 'pm'; };
const setOffset = (out, text) => { out.offset = parseOffset(text); };
const ignore = () => {};

// token: [format(wall, ms, timeZone), input pattern, store the matched text].
// `wall` is a Date whose UTC fields hold the local time in the target zone.
const TOKENS = {
  YYYY: [(d) => pad(d.getUTCFullYear(), 4), /\d{4}/g, setNumber('year')],
  YY: [(d) => pad(d.getUTCFullYear(), 4).slice(-2), /\d\d/g,
    (out, text) => { out.year = Number(text) + (text > 68 ? 1900 : 2000); }],
  Q: [(d) => Math.floor(d.getUTCMonth() / 3) + 1, /[1-4]/g,
    (out, text) => { out.month = (text - 1) * 3 + 1; }],
  MMMM: [(d) => MONTHS[d.getUTCMonth()], MONTH, setMonth],
  MMM: [(d) => MONTHS[d.getUTCMonth()].slice(0, 3), MONTH, setMonth],
  MM: [(d) => pad(d.getUTCMonth() + 1), DIGITS, setNumber('month')],
  M: [(d) => d.getUTCMonth() + 1, DIGITS, setNumber('month')],
  Do: [(d) => ordinal(d.getUTCDate()), /\d\d?(?:st|nd|rd|th)?/gi, (out, text) => { out.day = parseInt(text, 10); }],
  DD: [(d) => pad(d.getUTCDate()), DIGITS, setNumber('day')],
  D: [(d) => d.getUTCDate(), DIGITS, setNumber('day')],
  dddd: [(d) => WEEKDAYS[d.getUTCDay()], WEEKDAY, ignore],
  ddd: [(d) => WEEKDAYS[d.getUTCDay()].slice(0, 3), WEEKDAY, ignore],
  dd: [(d) => WEEKDAYS[d.getUTCDay()].slice(0, 2), WEEKDAY, ignore],
  d: [(d) => d.getUTCDay(), /\d/g, ignore],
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
  SSS: [(d) => pad(d.getUTCMilliseconds(), 3), /\d{3}/g, ignore],
  A: [meridiem, MERIDIEM, setMeridiem],
  a: [(d) => meridiem(d).toLowerCase(), MERIDIEM, setMeridiem],
  ZZ: [(d, ms) => formatOffset(d - ms, ''), OFFSET, setOffset],
  Z: [(d, ms) => formatOffset(d - ms, ':'), OFFSET, setOffset],
  // Zone names are ambiguous (CST is three zones), so the selected zone decides. The name in the
  // text only picks which pass of a repeated hour is meant.
  zzz: [(d, ms, timeZone) => zoneName(ms, timeZone, 'long'), ZONE, (out) => { out.zoneStyle = 'long'; }],
  z: [(d, ms, timeZone) => zoneName(ms, timeZone, 'short'), ZONE, (out) => { out.zoneStyle = 'short'; }],
  X: [(d, ms) => Math.floor(ms / 1000), /-?\d+/g, (out, text) => { out.ms = text * 1000; }],
  x: [(d, ms) => ms, /-?\d+/g, (out, text) => { out.ms = Number(text); }],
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

/**
 * The instants a local time can mean: one normally, two in a repeated hour, earliest first.
 * A skipped hour moves forward.
 */
function fromLocal(local, timeZone) {
  const DAY = 86400000;
  const before = offsetAt(local - DAY, timeZone);
  const after = offsetAt(local + DAY, timeZone);
  const matches = [...new Set([before, after])]
    .filter((offset) => offsetAt(local - offset, timeZone) === offset);
  return (matches.length ? matches : [before]).map((offset) => local - offset);
}

const wallClock = (ms, timeZone) => new Date(ms + offsetAt(ms, timeZone));

/** Format Unix seconds. Returns 'Invalid Date' when they are not a representable time. */
export function format(unix, formatString, timeZone) {
  const ms = new Date(unix * 1000).getTime();
  if (Number.isNaN(ms)) return 'Invalid Date';
  const wall = wallClock(ms, timeZone);
  if (Number.isNaN(wall.getTime())) return 'Invalid Date';
  return expand(formatString).replace(
    TOKEN_PATTERN,
    (token, literal) => literal ?? TOKENS[token][0](wall, ms, timeZone),
  );
}

/** Step over literal words such as "at" when they come next. Punctuation needs no step. */
function skipLiteral(input, position, literal) {
  const word = literal.trim();
  if (!/[a-z\d]/i.test(word)) return position;
  const found = input.indexOf(word, position);
  const isNext = found >= 0 && !/[a-z\d]/i.test(input.slice(position, found));
  return isNext ? found + word.length : position;
}

/**
 * Parse text to Unix seconds, or NaN when it does not fit the format. Each field is searched for
 * after the previous one, so extra spaces, punctuation and fractional seconds are allowed.
 */
export function parse(text, formatString, timeZone) {
  const pattern = expand(formatString);
  const out = {};
  let position = 0;
  let patternPosition = 0;

  for (const match of pattern.matchAll(TOKEN_PATTERN)) {
    const [token, literal] = match;
    position = skipLiteral(text, position, pattern.slice(patternPosition, match.index));
    patternPosition = match.index + token.length;
    if (literal !== undefined) {
      position = skipLiteral(text, position, literal);
      continue;
    }
    const [, tokenInput, store] = TOKENS[token];
    tokenInput.lastIndex = position;
    const found = tokenInput.exec(text);
    if (found) {
      store(out, found[0]);
      position = tokenInput.lastIndex;
      // Drop a fraction of a second, unless the format spells out what follows the point.
      if (/^ss?$/.test(token) && !/^[.,]/.test(pattern.slice(patternPosition))) {
        position += text.slice(position).match(/^(?:[.,]\d+)?/)[0].length;
      }
    } else if (!tokenInput.sticky) {
      return NaN;
    }
  }

  const { zoneStyle, ...fields } = out;
  if (Object.keys(fields).length === 0) return NaN;
  if (fields.ms !== undefined) return Math.floor(fields.ms / 1000);

  const today = wallClock(Date.now(), timeZone);
  const { year, month, day, minute = 0, second = 0, offset, pm } = fields;
  let { hour = 0 } = fields;
  if (pm !== undefined) hour = (hour % 12) + (pm ? 12 : 0);

  const local = Date.UTC(
    year ?? today.getUTCFullYear(),
    month === undefined ? (year === undefined ? today.getUTCMonth() : 0) : month - 1,
    day ?? (year === undefined && month === undefined ? today.getUTCDate() : 1),
    hour, minute, second,
  );
  if (offset !== undefined) return Math.floor((local - offset) / 1000);

  const instants = fromLocal(local, timeZone);
  const named = instants.find((ms) => zoneStyle && text.includes(zoneName(ms, timeZone, zoneStyle)));
  return Math.floor((named ?? instants[0]) / 1000);
}

/** Unix seconds of the most recent local midnight. */
export function startOfDay(unix, timeZone) {
  const wall = wallClock(unix * 1000, timeZone);
  return Math.floor(fromLocal(wall.setUTCHours(0, 0, 0, 0), timeZone)[0] / 1000);
}
