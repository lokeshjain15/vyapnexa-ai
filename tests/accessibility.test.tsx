// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Modal } from '../src/components/ui/Modal';
import { AppShell } from '../src/components/layout/AppShell';
import { DEFAULT_SETTINGS } from '../src/domain/validation';

afterEach(() => {
  cleanup();
});

describe('Accessibility compliance', () => {
  it('Modal renders semantic dialog with aria-modal, h2 heading, and Escape close', () => {
    const onClose = vi.fn();
    render(
      <Modal open title="Edit Product" onClose={onClose}>
        <p>Modal body</p>
      </Modal>,
    );

    const dialog = screen.getByRole('dialog', { hidden: true });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-labelledby');
    expect(screen.getByRole('heading', { level: 2, name: 'Edit Product', hidden: true })).toBeInTheDocument();

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('AppShell provides skip link, main landmark, and aria-current on active navigation', () => {
    render(
      <AppShell
        activeTab="inventory"
        onSelectTab={vi.fn()}
        settings={DEFAULT_SETTINGS}
        hasDemoItems={false}
        isDemoMode
        urgentCount={1}
        onOpenSettings={vi.fn()}
        onRequestResetDemo={vi.fn()}
      >
        <h1>Inventory</h1>
      </AppShell>,
    );

    const skipLink = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skipLink).toHaveAttribute('href', '#main-content');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');

    const activeNavButtons = screen
      .getAllByRole('button', { name: /Inventory/i })
      .filter((btn) => btn.getAttribute('aria-current') === 'page');
    expect(activeNavButtons.length).toBeGreaterThanOrEqual(1);
  });
});
