import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import NotificationCenter from '../src/components/NotificationCenter';

const mockRouter = { push: jest.fn() };
const mockRespondToFriendRequest = jest.fn();
const mockRespondToInvitation = jest.fn();
const mockMarkAllRead = jest.fn();
const mockRefresh = jest.fn();

jest.mock('../src/lib/auth', () => ({
  useAuth: () => ({ user: { id: 'player-1' } }),
}));

jest.mock('../src/lib/i18n/context', () => ({
  useI18n: () => ({ language: 'en', t: (key: string) => key }),
}));

jest.mock('next/navigation', () => ({
  usePathname: () => '/play',
  useRouter: () => mockRouter,
}));

jest.mock('../src/lib/notifications/NotificationContext', () => ({
  useNotifications: () => ({
    notifications: [
      {
        id: 'friend:request-1:pending',
        category: 'friends',
        title: 'notificationFriendRequest',
        description: '@Knight',
        createdAt: '2026-01-01T10:00:00.000Z',
        href: '/social',
        action: { type: 'friend', id: 'request-1' },
      },
      {
        id: 'invitation:invite-1:pending',
        category: 'invitations',
        title: 'notificationInvitationReceived',
        description: '@Rook · 3+2',
        createdAt: '2026-01-01T10:01:00.000Z',
        href: '/play',
        action: { type: 'invitation', id: 'invite-1' },
      },
    ],
    unreadCount: 2,
    loading: false,
    loadError: false,
    realtimeStatus: 'connected',
    toasts: [],
    sound: {
      muted: false,
      volume: 0.45,
      events: { friends: true, invitations: true, games: true, system: true },
    },
    soundError: null,
    refresh: mockRefresh,
    markAllRead: mockMarkAllRead,
    respondToFriendRequest: mockRespondToFriendRequest,
    respondToInvitation: mockRespondToInvitation,
    dismissToast: jest.fn(),
    updateSound: jest.fn(),
    updateSoundEvent: jest.fn(),
    testSound: jest.fn(),
  }),
}));

describe('global notification center', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRespondToFriendRequest.mockResolvedValue(undefined);
    mockRespondToInvitation.mockResolvedValue(null);
  });

  it('filters to friend activity and accepts the selected friend request', async () => {
    render(<NotificationCenter />);
    fireEvent.click(screen.getByRole('button', { name: 'notifications (2)' }));

    expect(mockMarkAllRead).toHaveBeenCalledTimes(1);
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'notificationsFriends' }));

    expect(screen.getByText('notificationFriendRequest')).toBeInTheDocument();
    expect(screen.queryByText('notificationInvitationReceived')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'notificationAccept' }));

    await waitFor(() => {
      expect(mockRespondToFriendRequest).toHaveBeenCalledWith('request-1', 'accept');
    });
  });

  it('accepts a game invitation and navigates to its returned game', async () => {
    mockRespondToInvitation.mockResolvedValue('game-123');
    render(<NotificationCenter />);
    fireEvent.click(screen.getByRole('button', { name: 'notifications (2)' }));
    fireEvent.click(screen.getByRole('button', { name: 'notificationsInvitations' }));
    fireEvent.click(screen.getByRole('button', { name: 'notificationAccept' }));

    await waitFor(() => {
      expect(mockRespondToInvitation).toHaveBeenCalledWith('invite-1', 'accept');
      expect(mockRouter.push).toHaveBeenCalledWith('/game/game-123');
    });
  });
});
