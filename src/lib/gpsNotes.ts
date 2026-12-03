export interface ParsedGpsCoords {
  lat: number;
  lng: number;
  accuracy?: string;
  mapsUrl: string;
}

export interface ParsedGpsNote {
  textWithoutGps: string;
  gps: ParsedGpsCoords | null;
}

const GPS_STAMP_PATTERN = /📍\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)(?:\s*\(([^)]*)\))?/g;

export function parseGpsNote(text: string | null | undefined): ParsedGpsNote {
  if (!text) return { textWithoutGps: '', gps: null };

  let gps: ParsedGpsCoords | null = null;
  const stripped = text.replace(GPS_STAMP_PATTERN, (_match, latStr, lngStr, accuracy) => {
    if (!gps) {
      const lat = Number(latStr);
      const lng = Number(lngStr);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        gps = {
          lat,
          lng,
          ...(accuracy ? { accuracy: String(accuracy).trim() } : {}),
          mapsUrl: `https://www.google.com/maps?q=${lat},${lng}`,
        };
      }
    }
    return '';
  });

  return { textWithoutGps: stripped.trim(), gps };
}

export function isGpsOnlyNote(text: string | null | undefined): boolean {
  if (!text) return false;
  const { textWithoutGps, gps } = parseGpsNote(text);
  return gps !== null && textWithoutGps.length === 0;
}