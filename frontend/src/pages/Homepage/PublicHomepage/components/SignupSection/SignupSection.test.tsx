import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SignupSection from './SignupSection'
import { submitPublicLead } from '../../api/publicHomepage.api'

vi.mock('../../api/publicHomepage.api', () => ({
  submitPublicLead: vi.fn(),
}))

describe('SignupSection', () => {
  beforeEach(() => {
    vi.mocked(submitPublicLead).mockReset()
    vi.mocked(submitPublicLead).mockResolvedValue({ message: 'ok' })
  })

  afterEach(() => vi.useRealTimers())

  it('shows success feedback before mounting a fresh signup form', async () => {
    render(<SignupSection />)

    fireEvent.change(document.getElementById('cohort-youthFirstName')!, { target: { value: 'Jordan' } })
    fireEvent.change(document.getElementById('cohort-youthLastName')!, { target: { value: 'Test' } })
    fireEvent.change(document.getElementById('cohort-dateOfBirth')!, { target: { value: `${new Date().getFullYear() - 14}-01-01` } })
    fireEvent.change(document.getElementById('cohort-school')!, { target: { value: 'Westview' } })
    fireEvent.change(document.getElementById('cohort-contactPhoneNumber')!, { target: { value: '519-555-0199' } })
    fireEvent.click(screen.getByRole('button', { name: 'Who is filling out this form?' }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Parent' }))
    fireEvent.click(screen.getByRole('button', { name: 'Relationship' }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Parent' }))
    fireEvent.click(screen.getByRole('button', { name: 'How Did You Hear About Us?' }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Online' }))
    vi.useFakeTimers()
    await act(async () => fireEvent.submit(screen.getByRole('button', { name: /submit/i }).closest('form')!))

    expect(submitPublicLead).toHaveBeenCalledOnce()

    expect(screen.getByText(/thank you for your submission/i)).toBeInTheDocument()
    expect(document.getElementById('cohort-youthFirstName')).toBeNull()
    act(() => vi.advanceTimersByTime(2500))
    expect(document.getElementById('cohort-youthFirstName')).toHaveValue('')
    expect(screen.queryByText(/thank you for your submission/i)).not.toBeInTheDocument()
  })

  it('requires the primary contact phone number', async () => {
    render(<SignupSection />)

    fireEvent.change(document.getElementById('cohort-youthFirstName')!, { target: { value: 'Jordan' } })
    fireEvent.change(document.getElementById('cohort-youthLastName')!, { target: { value: 'Test' } })
    fireEvent.change(document.getElementById('cohort-dateOfBirth')!, { target: { value: `${new Date().getFullYear() - 14}-01-01` } })
    fireEvent.change(document.getElementById('cohort-school')!, { target: { value: 'Westview' } })
    fireEvent.submit(screen.getByRole('button', { name: /submit/i }).closest('form')!)

    expect(await screen.findByText(/contact phone number is required/i)).toBeInTheDocument()
    expect(submitPublicLead).not.toHaveBeenCalled()
  })
})
