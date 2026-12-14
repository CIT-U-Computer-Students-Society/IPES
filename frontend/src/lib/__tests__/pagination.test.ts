// @vitest-environment node
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { api } from '../api';
import { extractEndpoint, fetchAllPages } from '../pagination';

vi.mock('../api', () => ({
  api: {
    get: vi.fn(),
  },
}));

describe('pagination traversal (#273)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('extractEndpoint', () => {
    it('extracts endpoint and search from full DRF absolute next URL', () => {
      expect(
        extractEndpoint('http://127.0.0.1:8000/api/users/?organization_id=1&page=2')
      ).toBe('/users/?organization_id=1&page=2');
    });

    it('extracts endpoint from relative URL with /api prefix', () => {
      expect(extractEndpoint('/api/units/?page=3')).toBe('/units/?page=3');
    });

    it('preserves relative endpoint without /api prefix', () => {
      expect(extractEndpoint('/positions/?page=2')).toBe('/positions/?page=2');
    });
  });

  describe('fetchAllPages', () => {
    it('returns array directly if backend returns non-paginated list', async () => {
      vi.mocked(api.get).mockResolvedValueOnce({
        json: async () => [{ id: 1 }, { id: 2 }],
      } as Response);

      const results = await fetchAllPages('/test/');
      expect(results).toEqual([{ id: 1 }, { id: 2 }]);
      expect(api.get).toHaveBeenCalledTimes(1);
    });

    it('returns single page results when next is null', async () => {
      vi.mocked(api.get).mockResolvedValueOnce({
        json: async () => ({
          count: 2,
          next: null,
          previous: null,
          results: [{ id: 1 }, { id: 2 }],
        }),
      } as Response);

      const results = await fetchAllPages('/test/');
      expect(results).toEqual([{ id: 1 }, { id: 2 }]);
      expect(api.get).toHaveBeenCalledTimes(1);
    });

    it('traverses all pages across next links and combines all results', async () => {
      vi.mocked(api.get)
        .mockResolvedValueOnce({
          json: async () => ({
            count: 25,
            next: 'http://127.0.0.1:8000/api/users/?page=2',
            results: Array.from({ length: 20 }, (_, i) => ({ id: i + 1 })),
          }),
        } as Response)
        .mockResolvedValueOnce({
          json: async () => ({
            count: 25,
            next: null,
            results: Array.from({ length: 5 }, (_, i) => ({ id: i + 21 })),
          }),
        } as Response);

      const results = await fetchAllPages('/users/');
      expect(results).toHaveLength(25);
      expect(results[0]).toEqual({ id: 1 });
      expect(results[24]).toEqual({ id: 25 });
      expect(api.get).toHaveBeenCalledTimes(2);
      expect(api.get).toHaveBeenNthCalledWith(1, '/users/?page_size=200');
      expect(api.get).toHaveBeenNthCalledWith(2, '/users/?page=2');
    });

    it('preserves an explicit page_size query parameter', async () => {
      vi.mocked(api.get).mockResolvedValueOnce({
        json: async () => ({ count: 2, next: null, results: [{ id: 1 }, { id: 2 }] }),
      } as Response);

      await fetchAllPages('/users/?page_size=50');
      expect(api.get).toHaveBeenCalledWith('/users/?page_size=50');
    });

    it('fetches remaining numbered pages concurrently while preserving page order', async () => {
      let inFlight = 0;
      let maxInFlight = 0;

      vi.mocked(api.get).mockImplementation(async (endpoint: string) => {
        if (endpoint === '/items/?org=1&page_size=200') {
          return {
            json: async () => ({
              count: 100,
              next: 'http://127.0.0.1:8000/api/items/?org=1&page=2&page_size=200',
              results: Array.from({ length: 20 }, (_, i) => ({ id: i + 1 })),
            }),
          } as Response;
        }
        const match = endpoint.match(/page=(\d+)/);
        const page = match ? Number(match[1]) : 1;
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        // Resolve later pages faster than earlier ones to prove ordering is preserved
        await new Promise((resolve) => setTimeout(resolve, (6 - page) * 5));
        inFlight -= 1;
        const start = (page - 1) * 20;
        return {
          json: async () => ({
            count: 100,
            next: page < 5 ? `http://127.0.0.1:8000/api/items/?org=1&page=${page + 1}` : null,
            results: Array.from({ length: 20 }, (_, i) => ({ id: start + i + 1 })),
          }),
        } as Response;
      });

      const results = await fetchAllPages<{ id: number }>('/items/?org=1');
      expect(results).toHaveLength(100);
      expect(results.map((r) => r.id)).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
      expect(maxInFlight).toBeGreaterThan(1);
      expect(api.get).toHaveBeenCalledTimes(5);
    });

    it('falls back to sequential traversal when total count is absent', async () => {
      vi.mocked(api.get)
        .mockResolvedValueOnce({
          json: async () => ({
            next: 'http://127.0.0.1:8000/api/cursor/?cursor=abc',
            results: [{ id: 1 }],
          }),
        } as Response)
        .mockResolvedValueOnce({
          json: async () => ({
            next: null,
            results: [{ id: 2 }],
          }),
        } as Response);

      const results = await fetchAllPages<{ id: number }>('/cursor/');
      expect(results).toEqual([{ id: 1 }, { id: 2 }]);
      expect(api.get).toHaveBeenCalledTimes(2);
    });
  });
});
