import { parseAddress, toLookupAddress } from './ip-address';
import { MAX_DATABASE_ROWS, MAX_ORGANISATION_LENGTH } from './ip-intel.constants';
import type { AddressLocation, ParsedAddress, RangeDatabase } from './ip-intel.types';

const COUNTRY_CODE = /^[A-Z]{2}$/;
const AS_NUMBER = /^\d{1,10}$/;

function unquote(field: string): string {
  const text = field.trim();
  return text.length > 1 && text.startsWith('"') && text.endsWith('"') ? text.slice(1, -1) : text;
}

function toLocation(asnText: string, countryText: string, organisation: string): AddressLocation {
  const asn = AS_NUMBER.test(asnText) ? Number(asnText) : 0;
  // AS 0 is how iptoasn marks a range nobody announces ("Not routed").
  const routed = asn > 0;
  return {
    asn: routed ? asn : null,
    country: COUNTRY_CODE.test(countryText) ? countryText : null,
    organisation:
      routed && organisation !== '' ? organisation.slice(0, MAX_ORGANISATION_LENGTH) : null,
  };
}

/**
 * Reads `range_start, range_end, AS_number, country_code, AS_description` lines, tab or comma
 * separated (the description may itself contain commas). Bad lines are skipped; a file with no
 * usable line, or more lines than the cap, is not a database and answers `null`.
 */
export function parseRangeDatabase(text: string): RangeDatabase | null {
  const database: RangeDatabase = { 4: [], 6: [] };
  const locations = new Map<string, AddressLocation>();
  const lines = text.split('\n');
  if (lines.length > MAX_DATABASE_ROWS) return null;
  for (const line of lines) {
    const separator = line.includes('\t') ? '\t' : ',';
    const [first = '', second = '', asn = '', country = '', ...rest] = line.split(separator);
    const start = parseAddress(unquote(first));
    const end = parseAddress(unquote(second));
    if (start === null || start.family !== end?.family) continue;
    if (start.value > end.value) continue;
    const organisation = unquote(rest.join(separator));
    const key = `${unquote(asn)}|${unquote(country)}|${organisation}`;
    const location = locations.get(key) ?? toLocation(unquote(asn), unquote(country), organisation);
    locations.set(key, location);
    database[start.family].push({ start: start.value, end: end.value, location });
  }
  if (database[4].length === 0 && database[6].length === 0) return null;
  for (const ranges of [database[4], database[6]]) {
    ranges.sort((a, b) => (a.start < b.start ? -1 : Number(a.start > b.start)));
  }
  return database;
}

/** Binary search for the last range starting at or before the address. Ranges do not overlap. */
export function findLocation(
  database: RangeDatabase,
  address: ParsedAddress,
): AddressLocation | null {
  const { family, value } = toLookupAddress(address);
  const ranges = family === 4 ? database[4] : database[6];
  let low = 0;
  let high = ranges.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const range = ranges.at(middle);
    if (range === undefined) break;
    if (value < range.start) high = middle - 1;
    else if (value > range.end) low = middle + 1;
    else {
      const { asn, country, organisation } = range.location;
      return asn === null && country === null && organisation === null ? null : range.location;
    }
  }
  return null;
}
