import { describe, expect, it } from 'vitest';
import {
  MISSING_CLIENT_IP,
  expandIpv6,
  rateLimitIdentity,
  trustedClientIp,
} from '../lib/client-ip.js';
import { clientIp } from '../lib/antibot.js';

function req(headers) {
  return new Request('https://contact.vientonorte.io/api/contact', { method: 'POST', headers });
}

describe('IP de confianza para límites de envío', () => {
  it('usa solo CF-Connecting-IP e ignora X-Forwarded-For', () => {
    const request = req({
      'CF-Connecting-IP': '203.0.113.10',
      'X-Forwarded-For': '198.51.100.1, 192.0.2.9',
    });
    expect(trustedClientIp(request)).toBe('203.0.113.10');
  });

  it('sin CF-Connecting-IP cae en el cubo missing aunque venga X-Forwarded-For', () => {
    const a = req({ 'X-Forwarded-For': '198.51.100.1' });
    const b = req({ 'X-Forwarded-For': '198.51.100.2' });
    expect(trustedClientIp(a)).toBe(MISSING_CLIENT_IP);
    expect(trustedClientIp(b)).toBe(MISSING_CLIENT_IP);
    expect(rateLimitIdentity(trustedClientIp(a))).toBe(MISSING_CLIENT_IP);
  });

  it('agrupa IPv6 por /64', () => {
    expect(rateLimitIdentity('2001:db8:abcd:0012:0000:0000:0000:0001')).toBe('2001:db8:abcd:12::/64');
    expect(rateLimitIdentity('2001:db8:abcd:12:ffff::99')).toBe('2001:db8:abcd:12::/64');
    expect(rateLimitIdentity('2001:db8:abcd:13::1')).toBe('2001:db8:abcd:13::/64');
  });

  it('IPv4 mapeada en IPv6 cuenta como esa IPv4', () => {
    expect(rateLimitIdentity('::ffff:203.0.113.10')).toBe('203.0.113.10');
  });

  it('expandIpv6 rechaza basura', () => {
    expect(expandIpv6('no-es-ip')).toBeNull();
    expect(rateLimitIdentity('no-es-ip')).toBe(MISSING_CLIENT_IP);
  });

  it('el límite de pagos conserva la lectura previa de IP', () => {
    const request = req({ 'X-Forwarded-For': '198.51.100.77' });
    expect(clientIp(request)).toBe('198.51.100.77');
  });
});
