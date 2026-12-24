import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { clearMemoryDatasetForTests } from './services/storageService';

describe('app entry and landing page', () => {
  afterEach(cleanup);

  beforeEach(() => {
    localStorage.clear();
    clearMemoryDatasetForTests();
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
  });

  it('opens on a welcome page and lets the user choose the production overview', async () => {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><App /></MemoryRouter>);

    expect(await screen.findByRole('heading', { name: 'Welcome to Aurelia Motor Works' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Know what to make, what you need, and where capacity is tight.' })).toBeTruthy();

    fireEvent.click(screen.getByRole('link', { name: /Open production overview/ }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Production overview' })).toBeTruthy());
  });

  it('keeps advanced scenario assumptions collapsed until requested', async () => {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><App /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('link', { name: 'Scenarios' }));
    expect(await screen.findByRole('heading', { name: 'What-if scenarios' })).toBeTruthy();

    const advanced = screen.getByText('Advanced: change production dependencies').closest('details');
    expect(advanced.open).toBe(false);
    fireEvent.click(screen.getByText('Advanced: change production dependencies'));
    expect(advanced.open).toBe(true);
    expect(advanced.querySelector('table')).toBeTruthy();
  });

  it('shows only orders from the selected planning month', async () => {
    const { container } = render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><App /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('link', { name: 'Demand planning' }));
    await screen.findByRole('heading', { name: 'Customer orders' });
    fireEvent.change(screen.getByLabelText('Planning period'), { target: { value: '2026-10' } });

    await waitFor(() => expect(container.querySelectorAll('.data-table tbody tr')).toHaveLength(3));
  });
});
