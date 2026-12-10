import { describe, expect, it } from 'vitest';

import { addressTags, parseTorExitList } from '../address-tags';
import { canonicalAddress, parseAddress } from '../ip-address';
import { findLocation, parseRangeDatabase } from '../range-database';

const TSV = [
  '198.51.100.0\t198.51.100.255\t64501\tDE\tHETZNER-AS',
  '192.0.2.0\t192.0.2.127\t64500\tUS\tEXAMPLE-NET - Example, Inc.',
  '203.0.113.0\t203.0.113.255\t0\tNone\tNot routed',
  '2001:db8::\t2001:db8:0:ffff:ffff:ffff:ffff:ffff\t64502\tNL\tCENSYS-ARIN-01',
  'garbage line',
  '',
].join('\n');

function lookup(text: string, source = TSV): unknown {
  const database = parseRangeDatabase(source);
  const address = parseAddress(text);
  if (database === null || address === null) throw new Error('bad fixture');
  return findLocation(database, address);
}

describe('offline range database', () => {
  it('finds IPv4 at both edges of a range, whatever order the file is in', () => {
    const expected = { country: 'US', asn: 64500, organisation: 'EXAMPLE-NET - Example, Inc.' };
    expect(lookup('192.0.2.0')).toEqual(expected);
    expect(lookup('192.0.2.127')).toEqual(expected);
    expect(lookup('198.51.100.7')).toMatchObject({ asn: 64501 });
  });

  it('answers null outside every range and for a range nobody announces', () => {
    expect(lookup('192.0.2.128')).toBeNull();
    expect(lookup('1.1.1.1')).toBeNull();
    expect(lookup('255.255.255.255')).toBeNull();
    expect(lookup('203.0.113.9')).toBeNull();
  });

  it('finds IPv6 in any spelling, and IPv4-mapped IPv6 as IPv4', () => {
    expect(lookup('2001:db8::1')).toMatchObject({ asn: 64502, country: 'NL' });
    expect(lookup('2001:0DB8:0000:0000:0000:0000:192.0.2.1')).toMatchObject({ asn: 64502 });
    expect(lookup('::ffff:192.0.2.5')).toMatchObject({ asn: 64500 });
    expect(lookup('2001:db9::1')).toBeNull();
    expect(lookup('::')).toBeNull();
  });

  it('reads comma separated and quoted lines, keeping commas in the description', () => {
    const csv = '"192.0.2.0","192.0.2.255","64500","US","Example, Inc."\r\n';
    expect(lookup('192.0.2.1', csv)).toEqual({
      country: 'US',
      asn: 64500,
      organisation: 'Example, Inc.',
    });
  });

  it.each([
    '',
    'not a database',
    '192.0.2.9\t192.0.2.1\t1\tUS\tbackwards',
    '192.0.2.1\t2001:db8::1\t1\tUS\tmixed families',
  ])('calls %j broken', (text) => {
    expect(parseRangeDatabase(text)).toBeNull();
  });
});

describe('address parsing', () => {
  it.each(['', 'localhost', '192.0.2.256', '192.0.2.1 ', 'fe80::1%eth0', '[::1]', '1::2::3'])(
    'refuses %j',
    (text) => {
      expect(parseAddress(text)).toBeNull();
    },
  );

  it('compresses IPv6 and leaves IPv4 alone', () => {
    expect(canonicalAddress('2001:0DB8:0:0:0:0:0:1')).toBe('2001:db8::1');
    expect(canonicalAddress('192.0.2.1')).toBe('192.0.2.1');
  });
});

describe('tags', () => {
  const tags = (organisation: string | null): string[] =>
    addressTags({
      address: '192.0.2.1',
      location: { country: null, asn: 1, organisation },
      torExits: null,
      banned: false,
    });

  it('names cloud providers by whole word only', () => {
    expect(tags('AMAZON-02')).toEqual(['cloud-provider']);
    expect(tags('OVH OVH SAS')).toEqual(['cloud-provider']);
    expect(tags('MOVHOST-NET')).toEqual([]);
    expect(tags(null)).toEqual([]);
  });

  it('names published research scanners', () => {
    expect(tags('CENSYS-ARIN-01')).toEqual(['known-scanner']);
    expect(tags('SHADOWSERVER-AS')).toEqual(['known-scanner']);
  });

  it('matches Tor exits by canonical address and combines with a past ban', () => {
    const torExits = parseTorExitList('# list\n2001:0db8:0::1\r\n192.0.2.9\nnonsense\n');
    expect(addressTags({ address: '2001:db8::1', location: null, torExits, banned: true })).toEqual(
      ['tor-exit', 'previously-banned'],
    );
    expect(parseTorExitList('nothing here')).toBeNull();
  });
});
