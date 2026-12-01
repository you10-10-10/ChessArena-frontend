import { Client } from 'pg';
import { runMigrations } from '../scripts/migrate';

jest.mock('pg', () => ({
  Client: jest.fn().mockImplementation(() => ({
    connect: jest.fn().mockResolvedValue(undefined),
    query: jest.fn().mockResolvedValue({}),
    end: jest.fn().mockResolvedValue(undefined),
  })),
}));

describe('database migration runner', () => {
  const mockedClient = Client;
  let originalDatabaseUrl;

  beforeEach(() => {
    jest.clearAllMocks();
    originalDatabaseUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'postgres://test';
  });

  afterEach(() => {
    if (originalDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }
  });

  it('applies friendship and serialized matchmaking RPCs in the schema transaction', async () => {
    await runMigrations();

    const client = mockedClient.mock.results[0].value;
    const queries = client.query.mock.calls.map(([query]) => query);

    expect(queries).toHaveLength(5);
    expect(queries[0]).toBe('BEGIN');
    expect(queries[1]).toContain('CREATE TABLE IF NOT EXISTS friendships');
    expect(queries[2]).toContain('CREATE OR REPLACE FUNCTION public.send_friend_request');
    expect(queries[2]).toContain('CREATE OR REPLACE FUNCTION public.respond_friend_request');
    expect(queries[3]).toContain('CREATE OR REPLACE FUNCTION public.join_matchmaking');
    expect(queries[3]).toContain("pg_advisory_xact_lock(hashtext('chessarena-matchmaking'))");
    expect(queries[4]).toBe('COMMIT');
  });

  it('applies the existing-installation compatibility patch by itself', async () => {
    await runMigrations('compatibility');

    const client = mockedClient.mock.results[0].value;
    const queries = client.query.mock.calls.map(([query]) => query);

    expect(queries).toHaveLength(3);
    expect(queries[0]).toBe('BEGIN');
    expect(queries[1]).toContain('ALTER TABLE public.games');
    expect(queries[1]).toContain('CREATE OR REPLACE FUNCTION public.apply_online_game_action');
    expect(queries[2]).toBe('COMMIT');
  });

  it('applies compatibility, matchmaking, invitation, and challenge migrations together for friend play', async () => {
    await runMigrations('friendPlay');

    const client = mockedClient.mock.results[0].value;
    const queries = client.query.mock.calls.map(([query]) => query);

    expect(queries).toHaveLength(7);
    expect(queries[0]).toBe('BEGIN');
    expect(queries[1]).toContain('CREATE OR REPLACE FUNCTION public.apply_online_game_action');
    expect(queries[2]).toContain('CREATE OR REPLACE FUNCTION public.join_matchmaking');
    expect(queries[2]).toContain("pg_advisory_xact_lock(hashtext('chessarena-matchmaking'))");
    expect(queries[3]).toContain('CREATE OR REPLACE FUNCTION public.send_game_invitation');
    expect(queries[4]).toContain('CREATE OR REPLACE FUNCTION public.respond_game_invitation');
    expect(queries[4]).toContain('One or both players already have an active game');
    expect(queries[5]).toContain('CREATE OR REPLACE FUNCTION public.accept_shareable_game_challenge');
    expect(queries[5]).toContain('recipient_id');
    expect(queries[6]).toBe('COMMIT');
  });
});
