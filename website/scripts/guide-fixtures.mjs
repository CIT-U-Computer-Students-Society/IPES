// One synthetic term. Every recording starts with a fresh snapshot of the relevant step.
export const term = 'AY 2026-2027 Midterm Evaluation';
export const ssg = 'CIT-U Supreme Student Government';
const organization = {
  id: 1, name: ssg, email: 'ssg@cit.edu', code: 'SSG26', is_active: true,
  period_year_start: '2026-08-01', period_year_end: '2027-05-31',
};
const units = ['Committee on Research', 'Finance Committee', 'Events & Logistics Committee', 'Executive Board']
  .map((name, i) => ({
    id: i + 1, name, type_id: i === 3 ? 2 : 1, organization_id: 1, members_count: 2,
    description: ['Student surveys and policy research', 'Budget planning and reporting',
      'Campus programs and event support', 'Student government leadership'][i],
  }));
const positions = [
  ['Research Officer', 2], ['Committee Head', 1], ['VP for Internal Affairs', 1],
  ['Finance Officer', 2], ['Events Officer', 2], ['President', 1],
].map(([name, rank], i) => ({ id: i + 1, name, rank, organization_id: 1 }));
const users = [
  [10, 'Maria', 'Santos', 1, 1], [11, 'Juan', 'Dela Cruz', 1, 2], [1, 'Alex', 'Rivera', 4, 3],
  [12, 'Lara', 'Tan', 2, 2], [13, 'Miguel', 'Reyes', 3, 2], [14, 'Iris', 'Lim', 2, 4],
  [15, 'Paolo', 'Garcia', 3, 5], [16, 'Sofia', 'Navarro', 4, 6],
].map(([id, first_name, last_name, unit_id, position_id]) => ({
  id, first_name, last_name, is_active: true, date_joined: '2026-08-12',
  email: (first_name + '.' + last_name.replaceAll(' ', '') + '@cit.edu').toLowerCase(),
  memberships: [{
    id: id + 100, organization_id: 1, organization_name: ssg, organization_email: organization.email,
    unit_id, unit_name: units[unit_id - 1].name, position_id, position_name: positions[position_id - 1].name,
    position_rank: positions[position_id - 1].rank, role: id === 1 ? 'Admin' : 'Member', is_active: true,
  }],
}));
const [maria, juan, alex] = users;
const fullName = u => u.first_name + ' ' + u.last_name;
export const email = maria.email;
export const report = {
  id: 42, organization_id: 1, user_id: 10, user_name: fullName(maria), status: 'Pending',
  title: 'CIT-U Leadership Colloquium Research Report', type: 'presentation', date_completed: '2026-10-15',
  description: 'Compiled survey datasets, authored executive findings, and presented the 2026 Student Governance Research Report to 180 student leaders.',
  proof_link: 'https://drive.google.com/drive/folders/cit-u-ssg-cor-2026-colloquium',
  created_at: '2026-10-28T13:15:00+08:00',
};
const portfolio = [
  [maria, 'Student Services Survey', 'project', 'Designed a survey on access to campus services.'],
  [juan, 'Student Consultation Forum', 'project', 'Led three focus groups and shared student priorities with the board.'],
  [users[3], 'Budget Planning Workshop', 'training', 'Facilitated budget planning for committee leads.'],
].map(([user, title, type, description], i) => ({
  id: 41 - i, user_id: user.id, user_name: fullName(user), organization_id: 1, title, type, description,
  date_completed: '2026-10-0' + (8 - i), status: 'Verified', verified_by: 1, verified_by_name: fullName(alex),
  created_at: '2026-10-10T09:00:00+08:00', verified_at: '2026-10-11T10:00:00+08:00',
}));
const categories = ['Collaborates with peers', 'Communicates clearly', 'Meets deadlines'];
const questions = [...categories, 'What should this officer keep doing or improve?'].map((text, i) => ({
  id: 21 + i, form_id: 12, text, order: i + 1, is_required: true,
  ...(i < 3 ? { input_type: 'rating', weight: 1, min_value: 1, max_value: 5 } : { input_type: 'textarea', weight: 0 }),
}));
const previous = { id: 9, title: 'AY 2025-2026 Final Evaluation' };
function performance(released) {
  const history = [{ period: previous.title, score: 4.4, evaluators: 5 }];
  const forms = [previous];
  if (released) {
    forms.unshift({ id: 12, title: term });
    history.unshift({ period: term, score: 4.6, evaluators: 5 });
  }
  return {
    available_forms: forms, selectedFormId: forms[0].id, evaluationHistory: history,
    overallScore: history[0].score, overallMaxScore: 5, evaluatorCount: history[0].evaluators,
    categoryScores: categories.map((name, i) => ({ name, score: (released ? [4.8, 4.6, 4.4] : [4.6, 4.4, 4.2])[i], maxScore: 5 })),
    feedbackComments: [
      { id: 1, type: 'positive', text: 'Maria turned survey findings into clear recommendations for the board.' },
      { id: 2, type: 'constructive', text: 'Share the survey outline earlier so each committee can suggest questions.' },
    ],
  };
}
const analytics = {
  overall_score: 4.45, total_evaluations: 36, participation_rate: 90,
  category_data: categories.map((name, i) => ({ name, score: [4.6, 4.45, 4.3][i] })),
  top_performers: [juan, users[3], maria].map((user, i) => ({
    rank: i + 1, name: fullName(user), unit: user.memberships[0].unit_name, score: [4.8, 4.7, 4.6][i], trend: 'up',
  })),
  unit_breakdown: units.map(({ name }, i) => ({
    unit: name, members: 2, avgScore: [4.7, 4.5, 4.2, 4.4][i], completion: [90, 100, 80, 90][i],
  })),
  unit_data: units.map(({ name }, i) => ({ name, value: [4.7, 4.5, 4.2, 4.4][i], color: ['#293f55', '#0891b2', '#d97706', '#059669'][i] })),
};
function auditEntries(released) {
  // Action names from backend/apps/audit/utils.py. The UI formats them for display.
  const events = [
    [31, '16:30', alex, 'evaluation.results_released'],
    [31, '15:20', maria, 'evaluation.submitted'],
    [30, '14:05', alex, 'accomplishment.verified'],
    [30, '09:15', alex, 'membership.updated'],
    [29, '11:35', juan, 'user.login'],
    [28, '13:15', maria, 'accomplishment.created'],
    [28, '08:30', alex, 'evaluation.form_published'],
  ];
  return events.slice(released ? 0 : 1).map(([day, time, user, action], i) => ({
    id: 70 - i, user_id: user.id, user_name: fullName(user), user_email: user.email, action,
    datetime: '2026-10-' + day + 'T' + time + ':00+08:00', ip_address: '192.0.2.' + (20 + user.id),
  }));
}
function rule(id, data) {
  const result = { id, form_id: 12, exclude_self: true, ...data };
  for (const side of ['evaluator', 'evaluatee']) {
    for (const [kind, items] of [['unit', units], ['position', positions]]) {
      const field = side + '_' + kind;
      result[field] ??= null;
      result[field + '_name'] = items.find(item => item.id === result[field])?.name ?? null;
    }
  }
  return result;
}

export async function installFixtures(page, path, scene) {
  const admin = path.startsWith('/admin/');
  let signedIn = path !== '/login';
  const user = admin ? alex : structuredClone(maria);
  if (!admin) user.memberships.push({
    id: 210, organization_id: 2, organization_name: "Computer Students' Society", organization_email: 'css@cit.edu',
    unit_id: 7, unit_name: 'Student Affairs', position_id: 8, position_name: 'Officer', position_rank: 2,
    role: 'Member', is_active: true,
  });
  const released = ['/member/results', '/admin/audit-log'].includes(path);
  const draft = ['form-builder', 'admin-form-and-rules'].includes(scene);
  const submitting = path === '/member/accomplishments';
  const reviewing = path === '/admin/accomplishments';
  const finalDay = released || path === '/admin/analytics' || scene === 'release-results' || path.startsWith('/member/evaluations');
  const when = draft ? '28T08:00' : submitting ? '28T13:15' : reviewing ? '30T14:05'
    : finalDay ? (released ? '31T16:35' : path.startsWith('/member/') ? '31T15:20' : '31T16:29') : '29T15:00';
  await page.clock.setFixedTime(new Date('2026-10-' + when + ':00+08:00'));
  const form = {
    id: 12, title: term, status: draft ? 'Draft' : released ? 'Released' : 'Active',
    description: 'Review collaboration, communication and delivery across the student government.',
    start_date: '2026-10-12', end_date: '2026-10-31', created_at: '2026-10-08', updated_at: '2026-10-28',
    organization_id: 1, created_by: 1, is_deleted: false, questions,
    assignments_count: draft ? 0 : 40, completed_assignments_count: draft ? 0 : 36,
    in_progress_assignments_count: draft ? 0 : 1, pending_assignments_count: draft ? 0 : 3,
  };
  const assignments = [juan, ...users.slice(3, 7)].map((peer, i) => ({
    id: 101 + i, evaluator_id: maria.id, evaluator_name: fullName(maria), evaluatee_id: peer.id,
    evaluatee_name: fullName(peer), evaluatee_email: peer.email, form_id: 12, form_title: term, form_status: form.status,
    due_date: form.end_date, status: i === 0 ? 'Pending' : i === 1 ? 'In Progress' : 'Completed',
    ...(i > 1 && { submitted_at: '2026-10-29T11:30:00+08:00', total_score: 4.33 }),
  }));
  const rules = [rule(1, { evaluator_unit: 2, evaluatee_unit: 4 })];
  const achievements = [...portfolio];
  if (!submitting && !draft) achievements.unshift(finalDay ? {
    ...report, status: 'Verified', verified_by: alex.id, verified_by_name: fullName(alex), verified_at: '2026-10-30T14:05:00+08:00',
  } : { ...report });
  const failures = [];
  await page.route('**/api/**', async route => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    const key = pathname.slice('/api/'.length);
    const send = (json, status = 200) => route.fulfill({ json, status });
    if (request.method() === 'POST') {
      const data = request.postDataJSON();
      switch (key) {
        case 'auth/login/':
          signedIn = true;
          return send({ user, message: 'Signed in' });
        case 'accomplishments/':
          achievements.unshift({ ...report, ...data });
          return send(achievements[0], 201);
        case 'accomplishments/42/verify/':
          return send(Object.assign(achievements[0], data, { verified_by: 1, verified_by_name: fullName(alex) }));
        case 'assignments/101/submit/':
          return send(Object.assign(assignments[0], data, { status: 'Completed', submitted_at: '2026-10-31T15:20:00+08:00', total_score: 4.67 }));
        case 'assignment-rules/':
          rules.push(rule(2, data));
          return send(rules.at(-1), 201);
        case 'forms/12/release_results/':
          form.status = 'Released';
          return send({ message: 'Results released', status: form.status });
      }
    } else if (request.method() === 'GET') {
      const logs = auditEntries(form.status === 'Released');
      const pending = achievements.filter(a => a.status === 'Pending');
      switch (key) {
        case 'auth/csrf/': return send({ csrfToken: 'offline-guide' });
        case 'auth/me/': return signedIn ? send(user) : send({ detail: 'Signed out' }, 401);
        case 'organizations/1/': return send(organization);
        case 'organizations/analytics_summary/': return send({
          total_units: units.length, total_members: users.length, pending_join_requests: 1,
          pending_accomplishments: pending.length, total_assignments: form.assignments_count,
          completed_assignments: form.completed_assignments_count, pending_assignments: form.pending_assignments_count,
        });
        case 'units/': return send(units);
        case 'positions/': return send(positions);
        case 'unit-types/': return send([{ id: 1, name: 'Committee' }, { id: 2, name: 'Board' }]);
        case 'users/': return send(users);
        case 'join-requests/': return send([{
          id: 20, user: 25, user_email: 'ana.lopez@cit.edu', user_first_name: 'Ana', user_last_name: 'Lopez',
          organization: 1, organization_name: ssg, status: 'Pending', created_at: '2026-10-28T09:30:00+08:00',
        }]);
        case 'forms/': return send([form]);
        case 'forms/12/': return send(form);
        case 'forms/12/questions/': return send(questions);
        case 'forms/12/completed_count/': return send({ completed_count: form.completed_assignments_count });
        case 'forms/12/analytics/': return send({ ...analytics, form_details: form });
        case 'assignment-rules/': return send(rules);
        case 'assignments/': return send(assignments);
        case 'assignments/my_pending/': return send(assignments.filter(a => a.status !== 'Completed'));
        case 'assignments/my_completed/': return send(assignments.filter(a => a.status === 'Completed'));
        case 'assignments/101/': return send(assignments[0]);
        case 'assignments/my_performance/': return send(performance(released));
        case 'responses/': return send([]);
        case 'accomplishments/my/': return send(achievements.filter(a => a.user_id === maria.id));
        case 'accomplishments/': return send(achievements.filter(a => !searchParams.has('status') || a.status === searchParams.get('status')));
        case 'accomplishments/summary/': return send({
          total: achievements.length, pending: pending.length, verified: achievements.length - pending.length, rejected: 0,
        });
        case 'accomplishments/evaluatee_profile/': return send({
          evaluatee_name: fullName(juan), unit_name: units[0].name, position_name: positions[1].name,
          accomplishments: achievements.filter(a => a.user_id === juan.id),
        });
        case 'audit/': return send(logs);
        case 'audit/stats/': return send({ total: logs.length, today: 2, logins: 1, updates: 1, creations: 1 });
      }
    }
    failures.push(request.method() + ' ' + pathname);
    return send({ detail: 'Unhandled guide request' }, 404);
  });
  return failures;
}
