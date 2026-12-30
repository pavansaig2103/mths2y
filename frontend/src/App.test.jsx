import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { optimiseProductionModel, solveProductionModel } from '../../shared/mathEngine.mjs';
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
    vi.stubGlobal('fetch', vi.fn(async (endpoint, options) => {
      const request = JSON.parse(options.body);
      const data = endpoint === '/api/solve'
        ? solveProductionModel(request.departmentOrder, request.inputMatrix, request.demandVector)
        : optimiseProductionModel(request);
      return { ok: true, status: 200, json: async () => ({ success: true, data }) };
    }));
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

  it('opens the production plan and calculates a saved plan', async () => {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><App /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('link', { name: 'Production plan' }));
    expect(await screen.findByRole('heading', { name: 'Production plan' })).toBeTruthy();
    const calculateButtons = screen.getAllByRole('button', { name: 'Calculate production plan' });
    expect(calculateButtons.length).toBeGreaterThan(1);

    fireEvent.click(calculateButtons[0]);
    expect(await screen.findByText('Solved successfully')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Department production requirements' })).toBeTruthy();

    const createObjectURL = vi.fn(() => 'blob:production-report');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    fireEvent.click(screen.getByRole('button', { name: 'Export report' }));
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob)));
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:production-report');
    click.mockRestore();
  });

  it('shows only orders from the selected planning month', async () => {
    const { container } = render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><App /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('link', { name: 'Customer orders' }));
    await screen.findByRole('heading', { name: 'Customer orders' });
    fireEvent.change(screen.getByLabelText('Planning period'), { target: { value: '2026-10' } });

    await waitFor(() => expect(container.querySelectorAll('.data-table tbody tr')).toHaveLength(3));
  });

  it('explains the production recipe and labels its values as assumptions', async () => {
    render(<MemoryRouter initialEntries={['/recipe']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><App /></MemoryRouter>);

    expect(await screen.findByRole('heading', { name: 'Production recipe' })).toBeTruthy();
    expect(screen.getByText(/not an engineering BOM/i)).toBeTruthy();
    expect(await screen.findByText(/0\.42 MEU of component-production activity/)).toBeTruthy();
  });

  it('calculates the staged walkthrough and displays intermediate example matrices', async () => {
    render(<MemoryRouter initialEntries={['/explorer']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><App /></MemoryRouter>);

    fireEvent.change(await screen.findByLabelText('Explorer calculation period'), { target: { value: '2026-11' } });
    fireEvent.click(screen.getByRole('button', { name: 'Calculate this month' }));
    expect(await screen.findByRole('heading', { name: 'Step 6: Interpret the production vector, x' })).toBeTruthy();
    expect(document.querySelector('.student-interpretations')).toBeTruthy();
    expect(document.querySelector('.learning-vector[aria-label="x vector"]')).toBeTruthy();
    expect(await screen.findByText((_, element) => element?.tagName === 'P' && element.textContent.includes('120 finished motors'))).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Calculate example' }));
    expect(await screen.findByRole('table', { name: 'Worked example system matrix I minus A' })).toBeTruthy();
    expect(screen.getByText(/210 raw-material units/)).toBeTruthy();
  });

  it('toggles a navigation-minimal presentation mode', async () => {
    const { container } = render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><App /></MemoryRouter>);

    const toggle = await screen.findByRole('button', { name: 'Presentation mode' });
    fireEvent.click(toggle);
    expect(container.querySelector('.app-shell').classList.contains('presentation-mode')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Exit presentation' }));
    expect(container.querySelector('.app-shell').classList.contains('presentation-mode')).toBe(false);
  });
});
