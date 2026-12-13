// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { calculateCompletionStats } from '../dashboardStats';

describe('calculateCompletionStats', () => {
  it.each([
    { statuses: undefined, active: 0, completed: 0, rate: 0 },
    { statuses: [], active: 0, completed: 0, rate: 0 },
    { statuses: ['Completed', 'Pending', 'In Progress'], active: 2, completed: 1, rate: 33 },
    { statuses: ['Completed', 'Completed'], active: 0, completed: 2, rate: 100 },
    { statuses: ['Pending'], active: 1, completed: 0, rate: 0 },
    { statuses: ['In Progress'], active: 1, completed: 0, rate: 0 },
    { statuses: ['Cancelled', 'Unknown', undefined], active: 0, completed: 0, rate: 0 },
    { statuses: ['Completed', 'Completed', 'Cancelled'], active: 0, completed: 2, rate: 67 },
  ])('counts assignments with statuses $statuses', ({ statuses, active, completed, rate }) => {
    expect(calculateCompletionStats(statuses?.map(status => ({ status })))).toEqual({
      activeEvaluations: active,
      completedEvaluations: completed,
      completionRate: rate,
    });
  });
});
