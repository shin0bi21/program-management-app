import { renderOpenModal } from '../../../../../../tests/queryClientTestUtils';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import HoursBreakdownModal from './HoursBreakdownModal';

const summary = {
  total: 12,
  title: 'Zoe Wilson',
  subtitle: 'Aug 2 – Aug 15',
  breakdown: [{ category: 'meeting' as const, categoryLabel: 'Meeting', hours: 12 }],
};

describe('HoursBreakdownModal', () => {
  it('displays the selected hours breakdown with category colors', () => {
    renderOpenModal(HoursBreakdownModal, summary);

    const dialog = screen.getByRole('dialog', { name: 'Zoe Wilson' });
    expect(within(dialog).getByText('Meeting').parentElement).toHaveClass('hours-category', 'meeting');
    expect(within(dialog).getByRole('img', { name: 'Breakdown of 12.00 hours' })).toBeInTheDocument();
  });
});
