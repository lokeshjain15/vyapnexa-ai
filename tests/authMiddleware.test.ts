import type { VercelRequest, VercelResponse } from '@vercel/node';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { getClientIp, getQueryParam, parseBody, setSecurityHeaders } from '../server/authMiddleware';

function createMockResponse() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown;
  const res = {
    setHeader: vi.fn((k: string, v: string) => {
      headers[k] = v;
    }),
    status: vi.fn((code: number) => {
      statusCode = code;
      return res;
    }),
    json: vi.fn((payload: unknown) => {
      body = payload;
      return res;
    }),
  } as unknown as VercelResponse;
  return { res, headers, getStatus: () => statusCode, getBody: () => body };
}

describe('authMiddleware HTTP helpers', () => {
  it('getQueryParam normalizes string, array, and missing query values', () => {
    const req = {
      query: {
        storeId: 'store-1',
        multi: ['first', 'second'],
      },
    } as unknown as VercelRequest;

    expect(getQueryParam(req, 'storeId')).toBe('store-1');
    expect(getQueryParam(req, 'multi')).toBe('first');
    expect(getQueryParam(req, 'missing')).toBeUndefined();
  });

  it('parseBody returns validated payload on valid input', () => {
    const schema = z.object({ name: z.string().min(2), qty: z.number().positive() });
    const req = { body: { name: 'Milk', qty: 5 } } as unknown as VercelRequest;
    const { res, getStatus } = createMockResponse();

    const parsed = parseBody(req, res, schema);
    expect(parsed).toEqual({ name: 'Milk', qty: 5 });
    expect(getStatus()).toBe(200);
  });

  it('parseBody sends 400 JSON and returns null on invalid input', () => {
    const schema = z.object({ name: z.string().min(2) });
    const req = { body: { name: '' } } as unknown as VercelRequest;
    const { res, getStatus, getBody } = createMockResponse();

    const parsed = parseBody(req, res, schema, 'Bad input');
    expect(parsed).toBeNull();
    expect(getStatus()).toBe(400);
    expect(getBody()).toHaveProperty('error');
  });

  it('getClientIp extracts first forwarded IP and setSecurityHeaders sets nosniff/no-store', () => {
    const req = {
      headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' },
      socket: {},
    } as unknown as VercelRequest;
    const { res, headers } = createMockResponse();

    expect(getClientIp(req)).toBe('203.0.113.10');
    setSecurityHeaders(res);
    expect(headers['Cache-Control']).toBe('no-store, max-age=0');
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
  });
});
