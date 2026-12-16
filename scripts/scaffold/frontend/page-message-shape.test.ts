import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';

import { dashboardPlan } from './components/dashboard.ts';
import { createContext } from './context.ts';
import { pagePlan } from './page/preset.ts';

test('generated pages and dashboards use the shared page message owner', () => {
  const context = createContext();
  const owner = 'frontend/src/pages/Staff/Hours/components';
  const page = pagePlan(context, 'Staff/ExampleRecords', 'ExampleRecord').files.get(
    join(context.frontendRoot, 'pages/Staff/ExampleRecords/ExampleRecords.tsx'),
  );
  const dashboard = dashboardPlan(context, owner, 'ExampleDashboard').files.get(
    join(context.repoRoot, owner, 'ExampleDashboard/ExampleDashboard.tsx'),
  );

  assert.ok(page && dashboard, 'Expected the generated page and dashboard components');
  assert.match(page, /<PageContainer\b/);
  assert.match(page, /\bmessages=\{/);
  assert.match(dashboard, /usePageMessageReporter\(undefined,\s*\w+,\s*\{\s*label: 'Retry',\s*onClick:/);
  assert.doesNotMatch(page + dashboard, /<PageMessageOverlay\b|PageMessageContext/);
});
