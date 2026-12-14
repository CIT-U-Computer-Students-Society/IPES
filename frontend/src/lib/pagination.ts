/**
 * Utility for transparent pagination traversal.
 */

import { api } from './api';

export function extractEndpoint(nextUrl: string): string {
  try {
    const url = new URL(nextUrl, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
    let path = url.pathname;
    if (path.startsWith('/api/')) {
      path = path.slice(4);
    } else if (path === '/api') {
      path = '/';
    }
    return `${path}${url.search}`;
  } catch {
    if (nextUrl.startsWith('/api/')) {
      return nextUrl.slice(4);
    }
    return nextUrl;
  }
}

const PAGE_FETCH_CONCURRENCY = 6;

function buildPageEndpoint(nextEndpoint: string, pageNumber: number): string | null {
  try {
    const url = new URL(nextEndpoint, 'http://localhost');
    if (url.searchParams.get('page') !== '2') {
      return null;
    }
    url.searchParams.set('page', String(pageNumber));
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}

export async function fetchAllPages<T>(initialEndpoint: string): Promise<T[]> {
  const firstResponse = await api.get(initialEndpoint);
  const firstData = await firstResponse.json() as {
    count?: number;
    results?: T[];
    next?: string | null;
  } | T[];

  if (Array.isArray(firstData)) {
    return firstData;
  }

  const results: T[] = [];
  if (Array.isArray(firstData.results)) {
    results.push(...firstData.results);
  }

  if (!firstData.next) {
    return results;
  }

  const nextEndpoint = extractEndpoint(firstData.next);
  const pageSize = Array.isArray(firstData.results) ? firstData.results.length : 0;

  // When DRF returns total count and standard numbered pagination (?page=2),
  // fetch remaining pages in bounded parallel batches while preserving order.
  if (
    typeof firstData.count === 'number' &&
    pageSize > 0 &&
    firstData.count > pageSize &&
    buildPageEndpoint(nextEndpoint, 2) !== null
  ) {
    const totalPages = Math.ceil(firstData.count / pageSize);
    const pageNumbers = Array.from({ length: totalPages - 1 }, (_, i) => i + 2);

    for (let i = 0; i < pageNumbers.length; i += PAGE_FETCH_CONCURRENCY) {
      const batch = pageNumbers.slice(i, i + PAGE_FETCH_CONCURRENCY);
      const batchPages = await Promise.all(
        batch.map(async (pageNum) => {
          const pageEndpoint = buildPageEndpoint(nextEndpoint, pageNum)!;
          const response = await api.get(pageEndpoint);
          const data = await response.json() as { results?: T[] } | T[];
          if (Array.isArray(data)) return data;
          return Array.isArray(data.results) ? data.results : [];
        })
      );
      for (const pageResults of batchPages) {
        results.push(...pageResults);
      }
    }

    return results;
  }

  // Fallback to sequential next-link traversal when total count is unavailable
  // or pagination uses non-numeric cursors.
  let endpoint: string | null = nextEndpoint;
  const seenEndpoints = new Set<string>([initialEndpoint]);

  while (endpoint) {
    if (seenEndpoints.has(endpoint)) {
      break;
    }
    seenEndpoints.add(endpoint);

    const response = await api.get(endpoint);
    const data = await response.json() as { results?: T[]; next?: string | null } | T[];

    if (Array.isArray(data)) {
      return data;
    }

    if (Array.isArray(data.results)) {
      results.push(...data.results);
    }

    endpoint = data.next ? extractEndpoint(data.next) : null;
  }

  return results;
}
