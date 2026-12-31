import { act, fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeYouthProfile } from '../../../../../tests/factories/youth';
import { renderWithQueryClient } from '../../../../../tests/queryClientTestUtils';
import { readTable, seedTableRows } from '../../../../../tests/tableTestUtils';
import type { YouthModalProps } from '../../YouthModal/YouthModal';
import YouthContactDashboard from './YouthContactDashboard';

const youthModal = vi.hoisted(() => ({ props: null as YouthModalProps | null }));

// The form and its save belong to YouthModal's own tests.
vi.mock('../../YouthModal/YouthModal', () => ({
  default: (props: YouthModalProps) => {
    youthModal.props = props;
    return null;
  },
}));

const youth = makeYouthProfile({ contacts: [{ id: 'contact-1', phoneNumber: '416-555-0101', type: 'parent' }] });
const dashboardProps = { queryKey: ['youth'], youth, canWrite: true, onSaved: vi.fn() };

describe('YouthContactDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    youthModal.props = null;
  });

  it('shows the primary contact without editing for read-only users', () => {
    renderWithQueryClient(<YouthContactDashboard {...dashboardProps} canWrite={false} />);

    expect(screen.getByText('416-555-0101')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Manage primary contact' })).not.toBeInTheDocument();
  });

  it('asks for a youth before offering to edit', () => {
    renderWithQueryClient(<YouthContactDashboard {...dashboardProps} youth={null} />);

    expect(screen.getByText('Select a youth to view the primary contact.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage primary contact' })).toBeDisabled();
  });

  it('updates the table row and hands back the saved profile', () => {
    const saved = makeYouthProfile({ contacts: [{ id: 'contact-1', phoneNumber: '416-555-0199', type: 'parent' }] });
    const { queryClient } = renderWithQueryClient(<YouthContactDashboard {...dashboardProps} />);
    seedTableRows(queryClient, ['youth', 'table'], [youth]);

    fireEvent.click(screen.getByRole('button', { name: 'Manage primary contact' }));
    expect(youthModal.props).toMatchObject({ mode: 'contact', youthData: youth });
    act(() => youthModal.props!.onSaved(saved));

    expect(readTable(queryClient, ['youth', 'table'])).toEqual({ rows: [saved], reloading: false });
    expect(dashboardProps.onSaved).toHaveBeenCalledExactlyOnceWith(saved);
  });
});
