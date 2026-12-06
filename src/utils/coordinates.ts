export interface ParsedCoordinates {
  lat: number;
  lng: number;
}

/**
 * Validates whether latitude and longitude are within valid WGS84 bounds.
 */
export function isValidLatLng(lat: number | null | undefined, lng: number | null | undefined): boolean {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

/**
 * Parses coordinate text or Google Maps URLs into { lat, lng }.
 * Supports formats like "-3.094123, 119.854321", "-3.094123 119.854321",
 * or Google Maps links containing @lat,lng, q=lat,lng, ll=lat,lng, or !3dlat!4dlng.
 */
export function parseCoordinateInput(raw: string): ParsedCoordinates | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Google Maps !3d<lat>!4d<lng> pattern (place pin coordinates)
  const bangMatch = trimmed.match(/!3d(-?\d{1,2}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/);
  if (bangMatch) {
    const lat = Number(bangMatch[1]);
    const lng = Number(bangMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // 2. Google Maps @lat,lng pattern
  const atMatch = trimmed.match(/@(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (atMatch) {
    const lat = Number(atMatch[1]);
    const lng = Number(atMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // 3. Query params like ?q=lat,lng, &ll=lat,lng, &destination=lat,lng, &center=lat,lng
  const queryMatch = trimmed.match(/(?:[?&](?:q|ll|destination|center|query)=)(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/i);
  if (queryMatch) {
    const lat = Number(queryMatch[1]);
    const lng = Number(queryMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // 4. Plain "lat, lng" or "lat lng"
  const plainMatch = trimmed.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,\s;]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (plainMatch) {
    const lat = Number(plainMatch[1]);
    const lng = Number(plainMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  return null;
}

/**
 * Formats coordinates nicely to 6 decimal places (~11 cm precision).
 */
export function formatCoordinates(lat: number, lng: number): string {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

/**
 * Builds an official Google Maps Directions URL using the universal Maps URLs v1 format.
 */
export function buildGoogleMapsDirectionsUrl(params: {
  destLat: number;
  destLng: number;
  origin?: { lat: number; lng: number } | string | null;
  travelMode?: 'DRIVING' | 'WALKING' | 'TWO_WHEELER';
}): string {
  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set('destination', `${params.destLat},${params.destLng}`);

  if (params.origin) {
    if (typeof params.origin === 'string' && params.origin.trim()) {
      url.searchParams.set('origin', params.origin.trim());
    } else if (typeof params.origin === 'object' && isValidLatLng(params.origin.lat, params.origin.lng)) {
      url.searchParams.set('origin', `${params.origin.lat},${params.origin.lng}`);
    }
  }

  if (params.travelMode === 'WALKING') {
    url.searchParams.set('travelmode', 'walking');
  } else if (params.travelMode === 'DRIVING' || params.travelMode === 'TWO_WHEELER') {
    url.searchParams.set('travelmode', 'driving');
  }

  return url.toString();
}

/**
 * Builds an official Google Maps Place/Pin URL using the universal Maps URLs v1 format.
 */
export function buildGoogleMapsPlaceUrl(lat: number, lng: number): string {
  const url = new URL('https://www.google.com/maps/search/');
  url.searchParams.set('api', '1');
  url.searchParams.set('query', `${lat},${lng}`);
  return url.toString();
}

