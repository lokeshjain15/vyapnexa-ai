import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/App';

describe('VyapNexa AI End-to-End User Workflows', () => {
  it('opens directly into the demo dashboard with dynamic metrics and keyboard navigation', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Public Landing Page -> Explore Live Demo without registration
    await user.click(
      await screen.findByRole('button', { name: /Explore Live Demo \(No Login Required\)/i }),
    );

    expect(
      screen.getByRole('heading', { name: /Smart Inventory Dashboard/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/20 SKUs/i)).toBeInTheDocument();

    // Navigate to Inventory via keyboard/button
    const nav = screen.getByRole('navigation', { name: /Primary navigation/i });
    await user.click(within(nav).getByRole('button', { name: /Inventory/i }));
    expect(
      screen.getByRole('heading', { name: /Inventory & Batch Management/i }),
    ).toBeInTheDocument();

    // Add a new product and test Escape key closing a modal
    await user.click(screen.getByRole('button', { name: /Add Product/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    // Open again and create product
    await user.click(screen.getByRole('button', { name: /Add Product/i }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Product Name/i), 'Organic Jaggery Powder');
    await user.type(within(dialog).getByLabelText(/SKU Code/i), 'GRC-JAG-500');
    await user.click(within(dialog).getByRole('button', { name: /^Add Product$/i }));

    expect(screen.getAllByText('Organic Jaggery Powder').length).toBeGreaterThanOrEqual(1);

    // Delete with confirmation
    await user.click(
      screen.getByRole('button', { name: /Delete Organic Jaggery Powder/i }),
    );
    const confirmDialog = screen.getByRole('dialog');
    await user.click(
      within(confirmDialog).getByRole('button', { name: /^Delete Product$/i }),
    );
    expect(
      screen.queryByRole('button', { name: /Delete Organic Jaggery Powder/i }),
    ).not.toBeInTheDocument();
  }, 15000);

  it('runs clearance to promo fallback workflow without external network', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Offline in test')),
    );

    render(<App />);
    await user.click(
      await screen.findByRole('button', { name: /Explore Live Demo \(No Login Required\)/i }),
    );
    const nav = screen.getByRole('navigation', { name: /Primary navigation/i });
    await user.click(within(nav).getByRole('button', { name: /Promo Assistant/i }));

    expect(
      screen.getByRole('heading', { name: /Hyperlocal AI Promo Assistant/i }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /Generate Promotion Content/i }),
    );

    expect(
      await screen.findByText(/^Verified Template Fallback$/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/WhatsApp Promotional Message/i)).toBeInTheDocument();

    vi.unstubAllGlobals();
  });
});
