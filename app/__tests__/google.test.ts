/** Google: Expo Go and expiry never crash, the token stays in memory, sensitive mail never leaves. */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { calendarBriefing, eventsUrl, listEvents } from '@/features/google/calendar';
import {
  connectGoogle,
  disconnectGoogle,
  googleGet,
  googleState,
  GoogleExpiredError,
  resetGoogle,
  restoreGoogle,
} from '@/features/google/connection';
import { listRecentMail, mailToSend, syncMail, type Mail } from '@/features/google/gmail';
import { isSensitiveMail } from '@/features/google/mailFilter';
import { resetGoogleLibrary } from '@/features/google/native';

const mockLibrary = {
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn().mockResolvedValue(true),
    hasPreviousSignIn: jest.fn().mockReturnValue(false),
    signIn: jest.fn(),
    signInSilently: jest.fn(),
    addScopes: jest.fn(),
    getTokens: jest.fn(),
    clearCachedAccessToken: jest.fn().mockResolvedValue(null),
    signOut: jest.fn().mockResolvedValue(null),
    revokeAccess: jest.fn().mockResolvedValue(null),
  },
  statusCodes: { SIGN_IN_CANCELLED: '12501' },
};
let mockNativeAvailable = true;
jest.mock('@/features/google/native', () => ({
  googleLibrary: () => (mockNativeAvailable ? mockLibrary : null),
  resetGoogleLibrary: () => {},
}));

const mockCallAi = jest.fn();
jest.mock('@/lib/ai', () => ({ callAi: (...args: unknown[]) => mockCallAi(...args) }));
const mockUpserts: unknown[] = [];
const mockKnown: string[] = [];
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ in: () => Promise.resolve({ data: mockKnown.map((source_ref) => ({ source_ref })), error: null }) }) }),
      upsert: (rows: unknown) => {
        mockUpserts.push(rows);
        return Promise.resolve({ error: null });
      },
    }),
  },
}));

const SCOPES = ['https://www.googleapis.com/auth/gmail.readonly', 'https://www.googleapis.com/auth/calendar.readonly'];
const user = (scopes = SCOPES) => ({ type: 'success', data: { user: { email: 'me@example.com' }, scopes } });

const fetchMock = jest.fn();
global.fetch = fetchMock as unknown as typeof fetch;
const reply = (status: number, body: unknown = {}) =>
  Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) });

beforeEach(async () => {
  mockNativeAvailable = true;
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-client.apps.googleusercontent.com';
  resetGoogle();
  resetGoogleLibrary();
  jest.clearAllMocks();
  mockLibrary.GoogleSignin.hasPreviousSignIn.mockReturnValue(false);
  mockLibrary.GoogleSignin.getTokens.mockResolvedValue({ accessToken: 'token-1', idToken: null });
  mockUpserts.length = 0;
  mockKnown.length = 0;
  await AsyncStorage.clear();
});

describe('the connection', () => {
  it('in Expo Go (no native module) says it needs the APK and never throws', async () => {
    mockNativeAvailable = false;
    expect(googleState().status).toBe('unavailable');
    await expect(connectGoogle()).resolves.toBe('unavailable');
    await expect(restoreGoogle()).resolves.toMatchObject({ status: 'unavailable' });
  });

  it('without the web client id it is unavailable too', async () => {
    delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    await expect(connectGoogle()).resolves.toBe('unavailable');
  });

  it('asks for the two read-only scopes, with no offline access', async () => {
    mockLibrary.GoogleSignin.signIn.mockResolvedValue(user());
    await expect(connectGoogle()).resolves.toBe('connected');
    expect(mockLibrary.GoogleSignin.configure).toHaveBeenCalledWith({
      webClientId: 'web-client.apps.googleusercontent.com',
      scopes: SCOPES,
      offlineAccess: false,
    });
    expect(googleState()).toEqual({ status: 'connected', email: 'me@example.com' });
  });

  it('a cancel changes nothing; a scope left out is not connected', async () => {
    mockLibrary.GoogleSignin.signIn.mockResolvedValue({ type: 'cancelled', data: null });
    await expect(connectGoogle()).resolves.toBe('cancelled');
    mockLibrary.GoogleSignin.signIn.mockResolvedValue(user([SCOPES[0]]));
    mockLibrary.GoogleSignin.addScopes.mockResolvedValue(null);
    await expect(connectGoogle()).resolves.toBe('missing_scopes');
    expect(googleState().status).not.toBe('connected');
  });

  it('a 401 gets one fresh token; a second 401 is "expired", not a crash', async () => {
    mockLibrary.GoogleSignin.signIn.mockResolvedValue(user());
    await connectGoogle();
    fetchMock.mockReturnValueOnce(reply(401)).mockReturnValueOnce(reply(200, { ok: 1 }));
    await expect(googleGet('https://www.googleapis.com/x')).resolves.toEqual({ ok: 1 });
    expect(mockLibrary.GoogleSignin.clearCachedAccessToken).toHaveBeenCalledWith('token-1');

    fetchMock.mockReturnValue(reply(401));
    await expect(googleGet('https://www.googleapis.com/x')).rejects.toBeInstanceOf(GoogleExpiredError);
    expect(googleState().status).toBe('expired');
  });

  it('a revoked login found on start is "expired"', async () => {
    mockLibrary.GoogleSignin.hasPreviousSignIn.mockReturnValue(true);
    expect(googleState().status).toBe('unknown');
    mockLibrary.GoogleSignin.signInSilently.mockRejectedValue(new Error('revoked'));
    await expect(restoreGoogle()).resolves.toMatchObject({ status: 'expired' });
  });

  it('a restore that never answers ends as "expired" instead of waiting forever', async () => {
    jest.useFakeTimers();
    mockLibrary.GoogleSignin.hasPreviousSignIn.mockReturnValue(true);
    mockLibrary.GoogleSignin.signInSilently.mockReturnValue(new Promise(() => {}));
    const restored = restoreGoogle();
    await jest.advanceTimersByTimeAsync(8000);
    await expect(restored).resolves.toMatchObject({ status: 'expired' });
    jest.useRealTimers();
  });

  it('keeps the token in memory only, and sends it only to Google', async () => {
    mockLibrary.GoogleSignin.signIn.mockResolvedValue(user());
    await connectGoogle();
    fetchMock.mockReturnValue(reply(200, {}));
    await googleGet('https://gmail.googleapis.com/gmail/v1/users/me/messages');
    const keys = await AsyncStorage.getAllKeys();
    const stored = await AsyncStorage.multiGet(keys);
    expect(JSON.stringify(stored)).not.toContain('token-1');
    expect(fetchMock.mock.calls.every(([url]) => String(url).startsWith('https://') && /google(apis)?\.com/.test(String(url)))).toBe(true);
  });

  it('disconnect revokes and forgets', async () => {
    mockLibrary.GoogleSignin.signIn.mockResolvedValue(user());
    await connectGoogle();
    await disconnectGoogle();
    expect(mockLibrary.GoogleSignin.revokeAccess).toHaveBeenCalled();
    expect(googleState().status).toBe('disconnected');
  });
});

describe('the mail filter', () => {
  const held = [
    ['Your OTP for login', 'Use 482913 to sign in', 'Swiggy'],
    ['Verification code', 'Your verification code is 1234', 'Instagram'],
    ['Action needed', '839201 is your Amazon OTP. Do not share it.', 'Amazon'],
    ['Reset your password', 'Click the link to reset your password', 'GitHub'],
    ['Password changed', 'Your password was changed', 'Google'],
    ['Security alert', 'New sign-in from Windows', 'Google'],
    ['Transaction alert', 'Rs. 2,500.00 has been debited from your a/c XX1234', 'alerts@hdfcbank.net'],
    ['Credit card statement', 'Your card statement for Nov is ready', 'Cards'],
    ['Payment successful', 'Payment of Rs 499 received for order #123', 'Zomato'],
    ['UPI', 'UPI txn of INR 150 debited', 'Notifications'],
    ['Aapke khate se', 'Aapke khate se 500 rupaye kate gaye', 'Sandesh'],
    ['Code', 'Yeh code kisi ke saath share na karein: 4421', 'App'],
    ['Login code', 'Your login code: 99881', 'Discord'],
    ['2-step verification', 'Turn on 2-step verification', 'Microsoft'],
    ['NEFT credit', 'NEFT of INR 10,000 credited', 'Sender'],
    ['Balance', 'Available balance is Rs 1,200', 'Sender'],
    ['Statement', 'Your account statement', 'statements@icicibank.com'],
    ['Paise kat gaye', 'Aapke paise kat gaye hain', 'Sender'],
    ['Card ending 4321', 'Transaction on card ending 4321', 'Sender'],
    ['Receipt for your payment', 'Thanks', 'Apple'],
  ];
  const kept = [
    ['Semester fees due', 'Please pay the fees by 16 December at the office', 'College office'],
    ['Project review moved', 'The review is now on Friday 3 pm', 'Team lead'],
    ['Kal meeting hai', 'Kal 11 baje office aana', 'Rahul'],
    ['Assignment submission', 'Submit your assignment before Monday', 'Professor'],
    ['Interview invite', 'Can you join an interview on 18 Dec?', 'HR'],
    ['Birthday party', 'Party on Saturday at 7', 'Priya'],
  ];

  it.each(held)('holds back "%s"', (subject, snippet, sender) => {
    expect(isSensitiveMail({ subject, snippet, sender })).toBe(true);
  });

  it.each(kept)('lets "%s" through', (subject, snippet, sender) => {
    expect(isSensitiveMail({ subject, snippet, sender })).toBe(false);
  });
});

describe('Gmail', () => {
  const mail = (id: string, subject: string, snippet: string, sender = 'Someone'): Mail => ({
    id, subject, sender, snippet, received: `2026-12-14T0${id.length}:00:00.000Z`,
  });

  function serveMail(mails: Mail[]) {
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/messages?')) return reply(200, { messages: mails.map(({ id }) => ({ id })) });
      const id = decodeURIComponent(/messages\/([^?]+)/.exec(url)?.[1] ?? '');
      const found = mails.find((one) => one.id === id);
      return reply(200, {
        id,
        snippet: found?.snippet,
        internalDate: String(Date.parse(found?.received ?? '')),
        payload: { headers: [{ name: 'Subject', value: found?.subject }, { name: 'From', value: `"${found?.sender}" <x@y.z>` }] },
        // A body Gmail never sends in metadata format; even so it is never read.
        body: 'FULL BODY',
      });
    });
  }

  async function connect() {
    mockLibrary.GoogleSignin.signIn.mockResolvedValue(user());
    await connectGoogle();
  }

  it('asks for 3 days without Promotions and Social, at most 40, metadata only', async () => {
    await connect();
    serveMail([mail('a', 'Hi', 'There')]);
    const read = await listRecentMail();
    const [listUrl] = fetchMock.mock.calls[0];
    expect(decodeURIComponent(listUrl)).toContain('maxResults=40&q=newer_than:3d -category:promotions -category:social');
    expect(fetchMock.mock.calls[1][0]).toContain('format=metadata');
    expect(read[0]).toEqual({ id: 'a', subject: 'Hi', sender: 'Someone', snippet: 'There', received: expect.any(String) });
  });

  it('cuts the snippet to 300 characters', () => {
    const [kept] = mailToSend([mail('a', 'Fees', 'x'.repeat(300))], new Set());
    expect(kept.snippet).toHaveLength(300);
  });

  it('sends nothing filtered to suggest, and nothing that already has a card', async () => {
    await connect();
    serveMail([
      mail('otp', 'Your OTP', '482913 is your OTP'),
      mail('bank', 'Debit alert', 'Rs 500 debited from a/c XX12'),
      mail('fees', 'Semester fees due', 'Pay by 16 Dec'),
      mail('old', 'Old one', 'Already a card'),
    ]);
    mockKnown.push('old');
    mockCallAi.mockImplementation((_task, _input, validate) => Promise.resolve(validate({ cards: [] })));

    await expect(syncMail('2026-12-14', Date.parse('2026-12-14T06:00:00Z'))).resolves.toBe('done');
    const [task, input] = mockCallAi.mock.calls[0];
    expect(task).toBe('suggest');
    expect(input.items.map((item: { ref: string }) => item.ref)).toEqual(['fees']);
    expect(JSON.stringify(input)).not.toMatch(/OTP|482913|debited|token-1/);
  });

  it('runs at most once per 30 minutes, and does not send the same mail twice', async () => {
    await connect();
    serveMail([mail('fees', 'Semester fees due', 'Pay by 16 Dec')]);
    mockCallAi.mockImplementation((_t, _i, validate) => Promise.resolve(validate({ cards: [] })));
    const start = Date.parse('2026-12-14T06:00:00Z');
    await syncMail('2026-12-14', start);
    await expect(syncMail('2026-12-14', start + 10 * 60 * 1000)).resolves.toBe('skipped');
    await syncMail('2026-12-14', start + 31 * 60 * 1000);
    expect(mockCallAi).toHaveBeenCalledTimes(1);
  });

  it('turns a card into a suggestion with a link that opens the mail', async () => {
    await connect();
    serveMail([mail('fees', 'Semester fees due', 'Pay by 16 Dec', 'College office')]);
    mockCallAi.mockImplementation((_t, _i, validate) =>
      Promise.resolve(validate({ cards: [{ ref: 'fees', title: 'Fees bharo', starts_on: '2026-12-16' }] })),
    );
    await syncMail('2026-12-14', Date.now());
    const [rows] = mockUpserts as Record<string, unknown>[][];
    expect(rows[0]).toMatchObject({
      source_kind: 'mail',
      source_ref: 'fees',
      resource: { label: 'College office', url: 'https://mail.google.com/mail/u/0/#all/fees' },
    });
    expect(JSON.stringify(rows)).not.toContain('Pay by 16 Dec');
  });
});

describe('Calendar', () => {
  it('asks for the primary calendar from IST midnight today to 14 days on', () => {
    const url = new URL(eventsUrl('2026-12-12'));
    expect(url.pathname).toBe('/calendar/v3/calendars/primary/events');
    expect(url.searchParams.get('timeMin')).toBe('2026-12-11T18:30:00.000Z');
    expect(url.searchParams.get('timeMax')).toBe('2026-12-25T18:30:00.000Z');
    expect(url.searchParams.get('singleEvents')).toBe('true');
  });

  it('maps events and drops cancelled ones and bad links', async () => {
    mockLibrary.GoogleSignin.signIn.mockResolvedValue(user());
    await connectGoogle();
    fetchMock.mockReturnValue(
      reply(200, {
        items: [
          { id: 'e1', summary: 'Standup', start: { dateTime: '2026-12-12T10:00:00+05:30' }, end: { dateTime: '2026-12-12T10:15:00+05:30' }, htmlLink: 'https://calendar.google.com/e1' },
          { id: 'e2', status: 'cancelled', summary: 'Gone', start: { date: '2026-12-13' }, end: { date: '2026-12-14' } },
          { id: 'e3', start: { date: '2026-12-13' }, end: { date: '2026-12-14' }, htmlLink: 'javascript:x' },
        ],
      }),
    );
    expect(await listEvents('2026-12-12')).toEqual([
      { id: 'e1', title: 'Standup', start: '2026-12-12T10:00:00+05:30', end: '2026-12-12T10:15:00+05:30', link: 'https://calendar.google.com/e1' },
      { id: 'e3', title: '(Bina naam ka event)', start: '2026-12-13', end: '2026-12-14' },
    ]);
  });

  it('gives the briefing counts and titles for today and tomorrow only', () => {
    const events = [
      { id: '1', title: 'Standup', start: '2026-12-12T10:00:00+05:30', end: '2026-12-12T10:15:00+05:30' },
      { id: '2', title: 'Late call', start: '2026-12-12T19:00:00Z', end: '2026-12-12T19:30:00Z' },
      { id: '3', title: 'Next week', start: '2026-12-20T10:00:00+05:30', end: '2026-12-20T11:00:00+05:30' },
    ];
    expect(calendarBriefing(events, '2026-12-12')).toEqual({
      today: { count: 1, titles: ['Standup'] },
      tomorrow: { count: 1, titles: ['Late call'] },
    });
  });
});
