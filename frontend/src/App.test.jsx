import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { clearMemoryDatasetForTests } from './services/storageService';

describe('app entry and landing page', () => {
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
});
