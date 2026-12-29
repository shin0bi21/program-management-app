import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import SessionYouthChecklist from './SessionYouthChecklist';

describe('SessionYouthChecklist', () => {
  it.each([
    [true, 'No youth are enrolled in this cycle.'],
    [false, 'No youth have checked into this session yet.'],
  ])('explains an empty roster by enrollment mode (enrollment required: %s)', (enrollmentRequired, message) => {
    render(<SessionYouthChecklist enrollmentRequired={enrollmentRequired} roster={[]} savedYouth={undefined} selectedYouthIds={[]} loading={false} onChange={vi.fn()} />);

    expect(screen.getByText(message)).toBeInTheDocument();
  });

  it('labels each roster choice with the full youth name', () => {
    const roster = [{ youthId: 'youth-1', firstName: 'Maya', lastName: 'Thompson', status: null, notes: null }];
    render(<SessionYouthChecklist enrollmentRequired roster={roster} savedYouth={undefined} selectedYouthIds={[]} loading={false} onChange={vi.fn()} />);

    expect(screen.getByRole('checkbox', { name: 'Maya Thompson' })).toBeInTheDocument();
  });
});
