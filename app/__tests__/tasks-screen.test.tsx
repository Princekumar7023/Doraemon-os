/** The Tasks screen as Prince uses it, against an in-memory table. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { Alert, BackHandler, type AlertButton } from 'react-native';

import TasksScreen from '../app/(tabs)/tasks';
import { DENIED_ERROR, NETWORK_ERROR } from '../test-utils/errors';
import { createFakeTasksTable } from '../test-utils/fake-tasks-table';
import { glows } from '../test-utils/glows';

const mockTable = createFakeTasksTable();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: (name: string) => mockTable.from(name) },
}));

// The real picker is a native Android dialog. This records what the form asks it to show.
type PickerProps = {
  mode: 'date' | 'time';
  value: Date;
  presentation: string;
  onValueChange: (event: unknown, date: Date) => void;
  onDismiss: () => void;
};
let mockPicker: PickerProps | null = null;
jest.mock('@expo/ui/community/datetime-picker', () => ({
  __esModule: true,
  default: (props: PickerProps) => {
    const { useEffect } = require('react');
    mockPicker = props;
    useEffect(
      () => () => {
        mockPicker = null;
      },
      [],
    );
    return null;
  },
}));

// 12 Dec 2026, 10:00 IST.
const NOW = new Date('2026-12-12T04:30:00Z');

let client: QueryClient;
let back: Parameters<typeof BackHandler.addEventListener>[1][];

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const type = async (text: string) => {
  await fireEvent.changeText(screen.getByTestId('task-title'), text);
};
/** Acts as the user choosing in the native dialog: local wall-clock time, as the real one reports. */
const pick = async (date: Date) => {
  await act(async () => mockPicker!.onValueChange({}, date));
};

async function renderScreen() {
  await renderRouter(
    { index: TasksScreen },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await waitFor(() => expect(screen.getByTestId('add-task')).toBeOnTheScreen());
  await waitFor(() => expect(screen.queryByTestId('tasks-loading')).toBeNull());
}

beforeEach(() => {
  mockTable.reset();
  mockPicker = null;
  jest.useFakeTimers({ now: NOW });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  back = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    back.push(handler);
    return { remove: () => void back.splice(back.indexOf(handler), 1) };
  });
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('says when there are no tasks', async () => {
  await renderScreen();
  expect(screen.getByText('Abhi koi task nahi hai.')).toBeOnTheScreen();
});

it('filters by Today, All and Done', async () => {
  mockTable.add({ title: 'due today', due_at: '2026-12-11T19:00:00Z' });
  mockTable.add({ title: 'due later', due_at: '2026-12-20T04:00:00Z' });
  mockTable.add({ title: 'finished', done_at: '2026-12-10T04:00:00Z' });
  await renderScreen();

  expect(screen.getByText('due today')).toBeOnTheScreen();
  expect(screen.getByText('due later')).toBeOnTheScreen();
  expect(screen.getByText('finished')).toBeOnTheScreen();

  await press('filter-today');
  expect(screen.getByText('due today')).toBeOnTheScreen();
  expect(screen.queryByText('due later')).toBeNull();
  expect(screen.queryByText('finished')).toBeNull();

  await press('filter-done');
  expect(screen.getByText('finished')).toBeOnTheScreen();
  expect(screen.queryByText('due today')).toBeNull();
});

it('adds a task with a date, time and priority read as IST', async () => {
  await renderScreen();
  await press('add-task');
  await type('Dentist');

  await press('due-date');
  expect(mockPicker).toMatchObject({ mode: 'date', presentation: 'dialog' });
  await pick(new Date(2026, 11, 13, 9, 0));
  expect(mockPicker).toBeNull();

  await press('due-time');
  expect(mockPicker?.mode).toBe('time');
  await pick(new Date(2026, 11, 13, 0, 30));

  await press('priority-1');
  await press('save-task');

  await waitFor(() => expect(screen.getByText('Dentist')).toBeOnTheScreen());
  expect(mockTable.rows[0]).toMatchObject({
    title: 'Dentist',
    due_at: '2026-12-12T19:00:00.000Z',
    priority: 1,
  });
  expect(screen.getByText('High · Tomorrow, 12:30 AM')).toBeOnTheScreen();
});

it('saves a task without a due date, at medium priority', async () => {
  await renderScreen();
  await press('add-task');
  await type('Someday');
  await press('save-task');

  await waitFor(() => expect(screen.getByText('Someday')).toBeOnTheScreen());
  expect(mockTable.rows[0]).toMatchObject({ due_at: null, priority: 2 });
});

it('keeps the date empty when the picker is cancelled, and can clear a chosen one', async () => {
  await renderScreen();
  await press('add-task');

  await press('due-date');
  await act(async () => mockPicker!.onDismiss());
  expect(mockPicker).toBeNull();
  expect(screen.getByText('Set date')).toBeOnTheScreen();

  await press('due-time');
  await pick(new Date(2026, 11, 12, 17, 0));
  expect(screen.getByText('12 Dec 2026')).toBeOnTheScreen();
  expect(screen.getByText('5:00 PM')).toBeOnTheScreen();

  await press('due-clear');
  expect(screen.getByText('Set date')).toBeOnTheScreen();
  expect(screen.getByText('Set time')).toBeOnTheScreen();
});

it('does not save a blank title', async () => {
  await renderScreen();
  await press('add-task');
  await type('   ');
  await press('save-task');

  expect(screen.getByTestId('task-title')).toBeOnTheScreen();
  expect(mockTable.writes()).toEqual([]);
});

it('gives a new task today as its date when added from Today', async () => {
  await renderScreen();
  await press('filter-today');
  await press('add-task');
  await type('Call mom');
  await press('save-task');

  await waitFor(() => expect(screen.getByText('Call mom')).toBeOnTheScreen());
  expect(mockTable.rows[0].due_at).toBe('2026-12-11T18:30:00.000Z');
});

it('switches to All when the new task would be hidden by the filter', async () => {
  await renderScreen();
  await press('filter-done');
  await press('add-task');
  await type('Not done yet');
  await press('save-task');

  await waitFor(() => expect(screen.getByText('Not done yet')).toBeOnTheScreen());
  expect(screen.getByTestId('filter-all')).toBeSelected();
});

it('keeps what was typed when saving fails', async () => {
  await renderScreen();
  await press('add-task');
  await type('Buy milk');
  mockTable.error = NETWORK_ERROR;
  await press('save-task');

  await waitFor(() =>
    expect(screen.getByText('Save nahi hua. Internet check karke phir try karo.')).toBeOnTheScreen(),
  );
  expect(screen.getByTestId('task-title').props.value).toBe('Buy milk');
});

it('does not blame the internet when the server refuses a save', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  await renderScreen();
  await press('add-task');
  await type('Buy milk');
  mockTable.error = DENIED_ERROR;
  await press('save-task');

  await waitFor(() =>
    expect(
      screen.getByText('Save nahi hua. Server ne mana kar diya (code 42501). Thodi der baad try karo.'),
    ).toBeOnTheScreen(),
  );
  expect(screen.queryByText(/[Ii]nternet/)).toBeNull();
  expect(screen.getByTestId('task-title').props.value).toBe('Buy milk');
});

it('closes the form with Cancel or the Android back button', async () => {
  await renderScreen();

  await press('add-task');
  await press('cancel-task');
  expect(screen.queryByTestId('task-title')).toBeNull();

  await press('add-task');
  await act(async () => void back.at(-1)!({} as never));
  expect(screen.queryByTestId('task-title')).toBeNull();
  expect(screen.getByTestId('add-task')).toBeOnTheScreen();
});

it('toggles done with a tap', async () => {
  mockTable.add({ title: 'water plants' });
  await renderScreen();

  await press('toggle-task-1');
  await waitFor(() => expect(screen.getByTestId('toggle-task-1')).toBeChecked());
  expect(mockTable.rows[0].done_at).not.toBeNull();

  await press('toggle-task-1');
  await waitFor(() => expect(screen.getByTestId('toggle-task-1')).not.toBeChecked());
  expect(mockTable.rows[0].done_at).toBeNull();
});

it('deletes only after confirming, and only softly', async () => {
  let buttons: AlertButton[] = [];
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, shown) => {
    buttons = shown ?? [];
  });
  mockTable.add({ title: 'old task' });
  await renderScreen();

  await press('delete-task-1');
  expect(mockTable.writes()).toEqual([]);
  expect(buttons.map((button) => button.text)).toEqual(['Cancel', 'Delete']);

  await act(async () => buttons[1].onPress!());

  await waitFor(() => expect(screen.queryByText('old task')).toBeNull());
  expect(mockTable.rows[0].deleted_at).not.toBeNull();
});

it('shows a message when a change cannot be saved', async () => {
  mockTable.add({ title: 'water plants' });
  await renderScreen();
  mockTable.error = NETWORK_ERROR;

  await press('toggle-task-1');

  await waitFor(() =>
    expect(screen.getByText('Change save nahi hua. Internet check karo.')).toBeOnTheScreen(),
  );
  expect(screen.getByTestId('toggle-task-1')).not.toBeChecked();
});

it('offers a retry when the list cannot load', async () => {
  mockTable.add({ title: 'water plants' });
  mockTable.error = { message: 'offline' };
  await renderScreen();
  expect(screen.getByText('Tasks load nahi hue.')).toBeOnTheScreen();

  mockTable.error = null;
  await press('retry-tasks');

  await waitFor(() => expect(screen.getByText('water plants')).toBeOnTheScreen());
});

describe('editing a saved task', () => {
  // Tomorrow, 5:00:30 PM IST. The seconds show whether an untouched due date is rewritten.
  const DUE = '2026-12-13T11:30:30.000Z';
  const value = () => screen.getByTestId('task-title').props.value;
  const saved = () => waitFor(() => expect(screen.queryByTestId('task-title')).toBeNull());
  const open = async () => {
    await press('edit-task-1');
  };

  it('opens with every field filled in, without ticking the task', async () => {
    mockTable.add({ title: 'Dentist', due_at: DUE, priority: 1 });
    await renderScreen();
    await open();

    expect(value()).toBe('Dentist');
    expect(screen.getByText('13 Dec 2026')).toBeOnTheScreen();
    expect(screen.getByText('5:00 PM')).toBeOnTheScreen();
    expect(screen.getByTestId('priority-1')).toBeSelected();
    expect(mockTable.writes()).toEqual([]);
  });

  it('updates the same row with the new title, date, time and priority', async () => {
    mockTable.add({ title: 'Dentist', notes: 'keep me', due_at: DUE, priority: 1 });
    await renderScreen();
    await open();

    await type('Doctor');
    await press('due-date');
    await pick(new Date(2026, 11, 14, 9, 0));
    await press('due-time');
    await pick(new Date(2026, 11, 14, 0, 30));
    await press('priority-3');
    await press('save-task');

    await saved();
    expect(screen.getByText('Low · 14 Dec, 12:30 AM')).toBeOnTheScreen();
    expect(mockTable.rows).toEqual([
      expect.objectContaining({
        id: 'task-1',
        title: 'Doctor',
        notes: 'keep me',
        due_at: '2026-12-13T19:00:00.000Z',
        priority: 3,
        done_at: null,
        deleted_at: null,
      }),
    ]);
    expect(mockTable.writes().map((call) => call.op)).toEqual(['update']);
  });

  it('keeps the exact due instant when only the title changes', async () => {
    mockTable.add({ title: 'Dentist', due_at: DUE });
    await renderScreen();
    await open();
    await type('Dentist at Sharma clinic');
    await press('save-task');

    await saved();
    expect(mockTable.rows[0]).toMatchObject({ title: 'Dentist at Sharma clinic', due_at: DUE });
  });

  it('can remove the due date', async () => {
    mockTable.add({ title: 'Dentist', due_at: DUE });
    await renderScreen();
    await open();
    await press('due-clear');
    await press('save-task');

    await saved();
    expect(mockTable.rows[0].due_at).toBeNull();
  });

  it('writes nothing when nothing changed, or on Cancel and back', async () => {
    mockTable.add({ title: 'Dentist', due_at: DUE });
    await renderScreen();

    await open();
    await press('save-task');
    await saved();

    await open();
    await type('changed my mind');
    await press('cancel-task');

    await open();
    await type('changed my mind');
    await act(async () => void back.at(-1)!({} as never));

    await saved();
    expect(mockTable.writes()).toEqual([]);
  });

  it.each(['', '    '])('refuses the title "%s"', async (title) => {
    mockTable.add({ title: 'Dentist' });
    await renderScreen();
    await open();
    await type(title);

    expect(screen.getByTestId('save-task')).toBeDisabled();
    await press('save-task');
    expect(mockTable.writes()).toEqual([]);
  });

  it('saves once on a double tap', async () => {
    mockTable.add({ title: 'Dentist' });
    await renderScreen();
    await open();
    await type('Doctor');

    const button = screen.getByTestId('save-task');
    await act(async () => {
      void fireEvent.press(button);
      void fireEvent.press(button);
    });

    await saved();
    expect(mockTable.writes()).toHaveLength(1);
  });

  it('keeps what was typed and says why when saving fails', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockTable.add({ title: 'Dentist' });
    await renderScreen();
    await open();
    await type('Doctor');
    mockTable.error = DENIED_ERROR;
    await press('save-task');

    await waitFor(() => expect(screen.getByText(/code 42501/)).toBeOnTheScreen());
    expect(value()).toBe('Doctor');
    expect(mockTable.rows[0].title).toBe('Dentist');

    mockTable.error = null;
    await press('save-task');
    await saved();
    expect(mockTable.rows[0].title).toBe('Doctor');
  });

  it('switches to All when the edited task would leave Today', async () => {
    mockTable.add({ title: 'due today', due_at: '2026-12-11T19:00:00Z' });
    await renderScreen();
    await press('filter-today');
    await open();
    await press('due-clear');
    await press('save-task');

    await saved();
    expect(screen.getByTestId('filter-all')).toBeSelected();
    expect(screen.getByText('due today')).toBeOnTheScreen();
  });

  it('stays on Done after editing a finished task', async () => {
    mockTable.add({ title: 'finished', done_at: '2026-12-10T04:00:00Z' });
    await renderScreen();
    await press('filter-done');
    await open();
    await type('finished well');
    await press('save-task');

    await saved();
    expect(screen.getByTestId('filter-done')).toBeSelected();
    expect(screen.getByText('finished well')).toBeOnTheScreen();
  });
});

it('glows only on the one main button showing', async () => {
  await renderScreen();
  expect(glows()).toHaveLength(1);
  await press('add-task');
  // The form: Save is its main button, and waits for a title.
  expect(glows()).toHaveLength(0);
  await fireEvent.changeText(screen.getByTestId('task-title'), 'Doodh');
  expect(glows()).toHaveLength(1);
});

describe('repeating tasks and search', () => {
  // 12 Dec 2026 is a Saturday; 9 PM IST is still to come.
  const daily = () =>
    mockTable.add({
      id: 'gym',
      title: 'Gym',
      due_at: '2026-12-12T15:30:00.000Z',
      ...({ repeat_rule: 'daily', repeat_anchor: '2026-12-12T15:30:00.000Z' } as object),
    });

  it('moves a ticked one to its next date instead of finishing it, and can undo that', async () => {
    daily();
    await renderScreen();
    expect(screen.getByText(/Today, 9:00 PM · Roz/)).toBeOnTheScreen();

    await press('toggle-gym');
    expect(mockTable.rows[0]).toMatchObject({ due_at: '2026-12-13T15:30:00.000Z', done_at: null });
    expect(screen.getByText('Ho gaya. Agli baar: Tomorrow, 9:00 PM')).toBeOnTheScreen();
    // A second tap must not skip a day.
    await press('toggle-gym');
    expect(mockTable.writes()).toHaveLength(1);

    await press('undo-repeat');
    await waitFor(() => expect(mockTable.rows[0].due_at).toBe('2026-12-12T15:30:00.000Z'));
  });

  it('searches titles and notes', async () => {
    mockTable.add({ id: 'a', title: 'Bank', notes: 'passbook le jana' });
    mockTable.add({ id: 'b', title: 'Milk' });
    await renderScreen();
    await fireEvent.changeText(screen.getByTestId('task-search'), 'PASSBOOK');
    expect(screen.getByText('Bank')).toBeOnTheScreen();
    expect(screen.queryByText('Milk')).toBeNull();
  });

  it('saves a repeat, a style and notes from the form', async () => {
    await renderScreen();
    await press('add-task');
    await type('Rent');
    await press('due-date');
    await pick(new Date(2027, 0, 31, 12, 0));
    await press('repeat-monthly');
    await press('style-banner');
    await fireEvent.changeText(screen.getByTestId('task-notes'), 'UPI se');
    await press('save-task');

    await waitFor(() => expect(mockTable.rows).toHaveLength(1));
    expect(mockTable.rows[0]).toMatchObject({
      repeat_rule: 'monthly',
      repeat_anchor: '2027-01-30T18:30:00.000Z',
      remind_style: 'banner',
      notes: 'UPI se',
    });
  });
});

describe('the "⋮" menu', () => {
  it('holds Recently Deleted, with its count', async () => {
    mockTable.add({ title: 'gone', deleted_at: '2026-12-11T00:00:00Z' });
    await renderScreen();
    expect(screen.queryByTestId('open-trash')).toBeNull();

    await press('tasks-menu');
    await waitFor(() => expect(screen.getByTestId('open-trash-count')).toHaveTextContent('1'));
    await press('open-trash');

    expect(screen.queryByTestId('tasks-menu-sheet')).toBeNull();
    await waitFor(() => expect(screen.getByText('gone')).toBeOnTheScreen());
  });
});
