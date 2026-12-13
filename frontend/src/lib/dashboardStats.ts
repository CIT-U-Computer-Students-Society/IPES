export function calculateCompletionStats(assignments: ReadonlyArray<{ status?: string }> | undefined) {
  const activeEvaluations = assignments?.filter(
    ({ status }) => status === 'Pending' || status === 'In Progress'
  ).length ?? 0;
  const completedEvaluations = assignments?.filter(({ status }) => status === 'Completed').length ?? 0;
  const completionRate = assignments?.length
    ? Math.round((completedEvaluations / assignments.length) * 100)
    : 0;

  return { activeEvaluations, completedEvaluations, completionRate };
}
