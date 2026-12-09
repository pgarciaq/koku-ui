import { render, screen } from '@testing-library/react';
import React from 'react';

import userAccess from './userAccess';

// The `userAccess` routes load `components/permissions` as a chunk. A chunk
// that rejects (net::ERR_ABORTED, a redeploy, an offline pod) used to leave the
// route blank: the wrapper rendered null while loading and never caught the
// failure (#1148).
jest.mock('components/permissions', () => {
  throw new Error('Loading chunk permissionsWrapper failed.');
});

const Page = () => <div>page content</div>;
const ProtectedPage = userAccess(Page);

describe('userAccess chunk failure (#1148)', () => {
  it('renders the chunk failure card instead of a blank route', async () => {
    render(<ProtectedPage />);

    expect(await screen.findByText('This view failed to load')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument();
    expect(screen.queryByText('page content')).toBeNull();
  });
});
