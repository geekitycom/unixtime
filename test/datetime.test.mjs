import assert from 'node:assert/strict';
import { test } from 'node:test';
import { format, parse, startOfDay } from '../public/datetime.js';

const JUNE = 1718000000; // 2024-06-10T06:13:20Z
const CHICAGO = 'America/Chicago';

test('formats each kind of token', () => {
  const cases = [
    ['YYYY-MM-DD HH:mm:ss z', CHICAGO, '2024-06-10 01:13:20 CDT'],
    ['YYYY-MM-DDTHH:mm:ssZ', 'Asia/Kolkata', '2024-06-10T11:43:20+05:30'],
    ['lll', CHICAGO, 'Jun 10, 2024 1:13 AM'],
    ['LLLL', 'UTC', 'Monday, June 10, 2024 6:13 AM'],
    ['ddd Do MMMM YY [at] k:mm a ZZ', CHICAGO, 'Mon 10th June 24 at 1:13 am -0500'],
    ['zzz', CHICAGO, 'Central Daylight Time'],
    ['X x Q', 'Asia/Kolkata', '1718000000 1718000000000 2'],
  ];
  for (const [pattern, zone, expected] of cases) assert.equal(format(JUNE, pattern, zone), expected);
});

test('text converts back to the same instant', () => {
  const patterns = ['YYYY-MM-DD HH:mm:ss z', 'YYYY-MM-DDTHH:mm:ssZ', 'dddd, MMMM Do YYYY, h:mm:ss A',
    'YYYY-MM-DD kk:mm:ss zzz', 'zzz YYYY-MM-DD HH:mm:ss', 'YYYY-MM-DD zzz HH:mm:ss', 'z: YYYY-MM-DD HH:mm:ss',
    'YYYY-MM-DD (z), HH:mm:ss', 'HH:mm:ss zzz [on] Do [of] MMMM YYYY', 'YYYY-MM-DD [at] HH:mm:ss ZZ', 'X', 'x'];
  const zones = ['UTC', CHICAGO, 'Asia/Kolkata', 'Pacific/Auckland', 'America/Argentina/Salta'];
  for (const zone of zones) {
    for (const pattern of patterns) {
      for (const unix of [0, JUNE, 1704067199, 1735732800]) {
        assert.equal(parse(format(unix, pattern, zone), pattern, zone), unix, `${unix} ${pattern} ${zone}`);
      }
    }
  }
});

test('an offset in the text wins over the selected zone', () => {
  assert.equal(parse('2024-06-10T06:13:20Z', 'YYYY-MM-DDTHH:mm:ssZ', CHICAGO), JUNE);
});

test('a skipped hour moves forward and a repeated hour takes the first pass', () => {
  const at = (text) => format(parse(text, 'YYYY-MM-DD HH:mm', CHICAGO), 'HH:mm z', CHICAGO);
  assert.equal(at('2024-03-10 02:30'), '03:30 CDT');
  assert.equal(at('2024-11-03 01:30'), '01:30 CDT');
});

test('a zone name in the text picks the pass of a repeated hour', () => {
  for (const pattern of ['YYYY-MM-DD HH:mm:ss z', 'zzz YYYY-MM-DD HH:mm:ss']) {
    for (const unix of [1730615400, 1730619000]) {
      assert.equal(parse(format(unix, pattern, CHICAGO), pattern, CHICAGO), unix);
    }
  }
});

test('pasted text may differ from the format in punctuation and fractional seconds', () => {
  const ISO = 'YYYY-MM-DDTHH:mm:ssZ';
  const cases = [
    ['2024-06-10T06:13:20.000Z', ISO, JUNE],
    ['2024-06-10T11:43:20.123+05:30', ISO, JUNE],
    ['2024-06-10T06:13:20 Z', ISO, JUNE],
    ['  2024-06-10  01:13:20', 'YYYY-MM-DD HH:mm:ss z', JUNE],
    ['2024/6/10T1:13:20.5 CDT', 'YYYY-MM-DD HH:mm:ss z', JUNE],
    ['01:13:20.123 10/06/2024', 'HH:mm:ss DD/MM/YYYY', JUNE],
    ['01:13:20.123 10/06/2024', 'HH:mm:ss.SSS DD/MM/YYYY', JUNE],
    ['Jun 10, 2024, 1:13 PM', 'lll', JUNE - 20 + 43200],
    ['Jun 10, 2024 at 1:13 AM', 'lll', JUNE - 20],
    ['June 10 2024 1:13PM', 'lll', JUNE - 20 + 43200],
  ];
  for (const [text, pattern, expected] of cases) assert.equal(parse(text, pattern, CHICAGO), expected, text);
});

test('midnight is local, including on days when the clocks change', () => {
  assert.equal(startOfDay(JUNE, CHICAGO), 1717995600);
  assert.equal(startOfDay(1710100800, CHICAGO), 1710050400);
  assert.equal(format(startOfDay(1714122000, 'Africa/Cairo'), 'HH:mm', 'Africa/Cairo'), '01:00');
});

test('input that is not a time is reported', () => {
  assert.equal(format('abc', 'YYYY', 'UTC'), 'Invalid Date');
  assert.equal(format('9e99', 'YYYY', 'UTC'), 'Invalid Date');
  assert.equal(format(8640000000000, 'lll', 'Asia/Tokyo'), 'Invalid Date');
  assert.equal(format(-8640000000000, 'lll', CHICAGO), 'Invalid Date');
  for (const [text, pattern] of [
    ['hello', 'YYYY-MM-DD'], ['', 'YYYY-MM-DD'], ['2024-06-10', 'YYYY-MM-DD HH:mm'],
    ['Maybe 5 2024', 'MMMM D YYYY'], ['abc', 'foo'], ['UTC', 'z'],
  ]) assert.ok(Number.isNaN(parse(text, pattern, 'UTC')), `${text} as ${pattern}`);
});
