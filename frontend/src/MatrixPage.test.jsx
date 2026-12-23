import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import api from './api';
import { MatrixPage, WorkspaceProvider } from './App';

describe('dependency matrix editor', () => {
  afterEach(() => vi.restoreAllMocks());

  it('renders dimensions from departments and persists edited coefficients in matrix order', async () => {
    vi.spyOn(api, 'get').mockImplementation(async (path) => {
      if (path === '/health') return { success: true, data: { service: 'api', storage: 'localStorage' } };
      if (path === '/models') return { success: true, data: [{ id: 'industrial-motors', name: 'Industrial Motor Manufacturing' }] };
      if (path === '/departments') {
        return { success: true, data: [
          { _id: 'raw-id', name: 'Raw', code: 'RAW', active: true },
          { _id: 'assembly-id', name: 'Assembly', code: 'ASM', active: true },
        ] };
      }
      return { success: true, data: { departmentOrder: ['raw-id', 'assembly-id'], values: [[0, 2], [0, 0]] } };
    });
    const put = vi.spyOn(api, 'put').mockResolvedValue({ success: true, data: {} });
    render(<WorkspaceProvider><MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><MatrixPage /></MemoryRouter></WorkspaceProvider>);

    const coefficient = await screen.findByRole('spinbutton', { name: 'Raw input per Assembly output' });
    expect(coefficient.value).toBe('2');
    expect(within(coefficient.closest('table').querySelector('thead')).getAllByRole('columnheader')).toHaveLength(3);
    fireEvent.change(coefficient, { target: { value: '3.5' } });
    fireEvent.click(screen.getByRole('button', { name: /Save matrix/ }));

    await waitFor(() => expect(put).toHaveBeenCalledWith('/dependencies', {
      departmentOrder: ['raw-id', 'assembly-id'],
      values: [[0, 3.5], [0, 0]],
    }));
  });
});
