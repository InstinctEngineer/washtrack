// @ts-ignore bun:test is provided by the Bun runtime
import { describe, expect, test } from 'bun:test';
import { isGpsOnlyNote, parseGpsNote } from './gpsNotes';

describe('gpsNotes', () => {
  test('detects GPS-only submission stamps', () => {
    expect(isGpsOnlyNote('📍 40.856873, -98.376474 (±21m)')).toBe(true);
    expect(isGpsOnlyNote('  📍 42.031849, -91.689019 (±16m)  ')).toBe(true);
  });

  test('keeps human notes that also include a GPS stamp', () => {
    const note = 'Back door struggles to open\n📍 40.856766, -98.376608 (±19m)';
    expect(isGpsOnlyNote(note)).toBe(false);
    const parsed = parseGpsNote(note);
    expect(parsed.textWithoutGps).toBe('Back door struggles to open');
    expect(parsed.gps?.lat).toBeCloseTo(40.856766, 5);
    expect(parsed.gps?.lng).toBeCloseTo(-98.376608, 5);
    expect(parsed.gps?.accuracy).toBe('±19m');
    expect(parsed.gps?.mapsUrl).toBe('https://www.google.com/maps?q=40.856766,-98.376608');
  });

  test('handles plain text and empty values', () => {
    expect(isGpsOnlyNote('Needed oil change / cant start')).toBe(false);
    expect(parseGpsNote('Needed oil change / cant start')).toEqual({
      textWithoutGps: 'Needed oil change / cant start',
      gps: null,
    });
    expect(isGpsOnlyNote('')).toBe(false);
    expect(isGpsOnlyNote(null)).toBe(false);
  });
});