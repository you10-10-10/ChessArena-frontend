import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import PlayAFriendModal from '../src/components/PlayAFriendModal';

const mockPush = jest.fn();

jest.mock('../src/lib/auth', () => {
  const user = { id: 'player-1' };
  return { useAuth: () => ({ user }) };
});

jest.mock('../src/lib/i18n/context', () => {
  const t = (key: string) => key;
  return { useI18n: () => ({ language: 'en', t }) };
});

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: React.ComponentProps<'a'>) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

jest.mock('../src/lib/supabase/client', () => ({ supabase: null }));

const sentInvitations = [
  {
    id: 'pending-1',
    sender_id: 'player-1',
    receiver_id: 'player-2',
    game_mode: 'standard',
    time_control: '3+2',
    selected_color: 'random',
    status: 'pending',
    game_id: null,
    expires_at: '2099-01-01T00:00:00.000Z',
    created_at: '2026-03-01T10:00:00.000Z',
    receiver: { id: 'player-2', username: 'Knight', full_name: null, avatar_url: null, rating: 1200 },
  },
  {
    id: 'accepted-1',
    sender_id: 'player-1',
    receiver_id: 'player-3',
    game_mode: 'standard',
    time_control: '5+0',
    selected_color: 'random',
    status: 'accepted',
    game_id: 'game-123',
    expires_at: '2099-01-01T00:00:00.000Z',
    created_at: '2026-03-02T10:00:00.000Z',
    receiver: { id: 'player-3', username: 'Rook', full_name: null, avatar_url: null, rating: 1300 },
  },
];

describe('PlayAFriendModal sent invitations', () => {
  const originalFetch = global.fetch;
  const mockFetch = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ sent: sentInvitations, received: [] }),
    });
    global.fetch = mockFetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('collapses and reopens the sent list without changing invitations', async () => {
    render(<PlayAFriendModal isOpen onClose={jest.fn()} />);
    expect(mockFetch).toHaveBeenCalledWith('/api/invitations', { cache: 'no-store' });

    const toggle = await screen.findByRole('button', { name: 'sentInvitations (2)' });
    expect(screen.getByPlaceholderText('Search registered username (e.g. alexander, sarah)...')).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(screen.getByRole('region', { name: 'sentInvitations' })).toBeInTheDocument();
    expect(screen.getByText('@Knight')).toBeInTheDocument();
    expect(screen.getByText('notificationWaiting')).toBeInTheDocument();
    expect(screen.getAllByText(/invitationCreatedAt:/)).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'play' })).toHaveAttribute('href', '/game/game-123');

    fireEvent.click(screen.getByRole('button', { name: 'closeSentInvitations' }));
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'sentInvitations' })).not.toBeInTheDocument();
    });
    expect(toggle).toHaveFocus();
    expect(screen.getByRole('button', { name: 'sentInvitations (2)' })).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(screen.getByRole('region', { name: 'sentInvitations' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'sentInvitations' })).not.toBeInTheDocument();
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith('/api/invitations', { cache: 'no-store' });
  });
});
