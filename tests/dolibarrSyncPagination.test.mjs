import { describe, expect, it } from 'vitest';
import { dolibarrFetchAllPages } from '../backend/services/dolibarr/client.js';
import { mapDolibarrTaskStatus } from '../backend/services/dolibarr/taskSync.js';

describe('Dolibarr pagination and task status helpers', () => {
  it('fetches all pages until a partial page is returned', async () => {
    const pages = [[{ id: 1 }, { id: 2 }], [{ id: 3 }, { id: 4 }], [{ id: 5 }]];
    const calledPages = [];
    const result = await dolibarrFetchAllPages('/products', {
      limit: 2,
      requester: async (_ep, { query }) => {
        calledPages.push(query.page);
        return pages[query.page] || [];
      },
    });
    expect(calledPages).toEqual([0, 1, 2]);
    expect(result).toHaveLength(5);
  });

  it('stops cleanly when Dolibarr returns 404 on an empty page', async () => {
    const result = await dolibarrFetchAllPages('/tasks', {
      limit: 2,
      requester: async (_ep, { query }) => {
        if (query.page === 0) return [{ id: 10 }, { id: 11 }];
        throw new Error('Dolibarr API (404): Not Found');
      },
    });
    expect(result).toHaveLength(2);
  });

  it('maps Dolibarr task progress percentage to TaskStatus', () => {
    expect(mapDolibarrTaskStatus(0)).toBe('PENDIENTE');
    expect(mapDolibarrTaskStatus(45)).toBe('EN_PROGRESO');
    expect(mapDolibarrTaskStatus(100)).toBe('COMPLETADA');
  });
});
