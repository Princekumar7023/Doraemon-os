/** The Health hub and its screens: empty states, the profile, weight, workouts and the report. No network. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { Alert } from 'react-native';

import { INDIAN_BMI_NOTE, DISCLAIMER } from '@/lib/nutrition';

import CaloriesRoute from '../app/more/calories';
import HubRoute from '../app/more/health';
import ProfileRoute from '../app/more/health-profile';
import ReportsRoute from '../app/more/health-reports';
import NutritionRoute from '../app/more/nutrition';
import WaterRoute from '../app/more/water';
import WeightRoute from '../app/more/weight';
import WorkoutRoute from '../app/more/workout';
import { createFakeHealthTables } from '../test-utils/fake-health-tables';

const mockDb = createFakeHealthTables();
jest.mock('@/lib/supabase', () => ({
  supabase: { from: (name: string) => mockDb.from(name) },
}));
jest.mock('@/lib/auth', () => ({
  useAuth: () => ({ session: { user: { id: require('../test-utils/fake-health-tables').FAKE_USER_ID } } }),
}));
jest.mock('@/lib/ai', () => ({ ...jest.requireActual('@/lib/ai'), callAi: jest.fn() }));
jest.mock('@expo/ui/community/datetime-picker', () => ({ __esModule: true, default: () => null }));

// Tuesday 15 December 2026, 6 PM in India.
const NOW = new Date('2026-12-15T12:30:00Z');
const TODAY = '2026-12-15';

let client: QueryClient;

const press = async (testID: string) => {
  await fireEvent.press(screen.getByTestId(testID));
};
const type = async (testID: string, text: string) => {
  await fireEvent.changeText(screen.getByTestId(testID), text);
};
const shows = (testID: string, text: string | RegExp) =>
  expect(within(screen.getByTestId(testID)).getByText(text)).toBeOnTheScreen();
const says = (testID: string, text: string | RegExp) =>
  expect(screen.getByTestId(testID)).toHaveTextContent(text);
const see = (testID: string) => waitFor(() => expect(screen.getByTestId(testID)).toBeOnTheScreen());

async function open(route: () => React.JSX.Element) {
  await renderRouter(
    {
      index: route,
      'more/calories': CaloriesRoute,
      'more/nutrition': NutritionRoute,
      'more/water': WaterRoute,
      'more/weight': WeightRoute,
      'more/workout': WorkoutRoute,
      'more/health-reports': ReportsRoute,
      'more/health-profile': ProfileRoute,
    },
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
}

async function fillProfile(birthYear = '2001') {
  await press('profile-sex-male');
  await type('profile-birth-year', birthYear);
  await type('profile-height', '175');
  await type('profile-weight', '70');
  await press('profile-activity-moderate');
  await press('profile-goal-maintain');
}

beforeEach(() => {
  mockDb.reset();
  jest.useFakeTimers({ now: NOW });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
});

afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('the hub', () => {
  it('shows six tiles, the setup card, the week and a line of advice with nothing logged', async () => {
    await open(HubRoute);
    await see('health-setup');

    for (const tile of ['calories', 'nutrition', 'water', 'workout', 'weight', 'reports']) {
      expect(screen.getByTestId(`health-tile-${tile}`)).toBeOnTheScreen();
    }
    await waitFor(() => shows('health-tile-calories', '0 / 2000 kcal'));
    shows('health-tile-water', '0 / 3000 ml');
    expect(screen.queryByTestId('health-plan')).toBeNull();
    expect(screen.getByTestId('health-week')).toBeOnTheScreen();
    await waitFor(() => shows('health-tip', /Aaj abhi tak khana log nahi hua/));
    says('health-disclaimer', DISCLAIMER);
  });

  it('ticks the days with any food logged, Monday to Sunday', async () => {
    mockDb.addMeal({ logged_at: '2026-12-14T08:00:00.000Z' });
    await open(HubRoute);
    await waitFor(() =>
      expect(screen.getByTestId('health-week-2026-12-14')).toHaveProp('accessibilityLabel', 'Mon 14 Dec 2026, khana likha'),
    );
    expect(screen.getByTestId('health-week-2026-12-20')).toHaveProp('accessibilityLabel', 'Sun 20 Dec 2026, khana nahi likha');
  });

  it('adds a glass from the quick action', async () => {
    await open(HubRoute);
    await waitFor(() => expect(screen.getByTestId('health-quick-water')).toBeEnabled());
    await press('health-quick-water');

    await waitFor(() => shows('health-tile-water', '250 / 3000 ml'));
    expect(mockDb.water).toMatchObject([{ ml: 250 }]);
  });

  it('opens each screen from its tile', async () => {
    await open(HubRoute);
    await see('health-tile-weight');
    await press('health-tile-weight');
    expect(screen).toHavePathname('/more/weight');
  });

  it('sets up a profile, writes the targets and shows the plan', async () => {
    await open(HubRoute);
    await see('profile-form');
    await fillProfile();
    await press('profile-save');

    await see('body-card');
    expect(mockDb.profile).toMatchObject({ sex: 'male', birth_year: 2001, height_cm: 175, weight_kg: 70, kcal_override: null });
    expect(mockDb.settings).toMatchObject({ calorie_goal: 2594, water_goal_ml: 2450 });
    shows('bmi-chip', 'BMI 22.9 · Normal');
    says('bmi-note', INDIAN_BMI_NOTE);
    await waitFor(() => shows('plan-card', '2594 kcal'));
    says('plan-macros', 'Protein 84 g · Carbs 403 g · Fat 72 g');
  });

  it('says what is wrong and saves nothing', async () => {
    await open(HubRoute);
    await see('profile-form');
    await press('profile-save');

    says('profile-problem', 'Male ya female chuno.');
    expect(mockDb.writes()).toEqual([]);
  });

  it('keeps a water goal typed by hand', async () => {
    mockDb.settings = { water_goal_ml: 3500, calorie_goal: 2000 };
    await open(ProfileRoute);
    await see('profile-form');
    await fillProfile();
    await press('profile-save');

    await see('body-card');
    expect(mockDb.settings).toMatchObject({ calorie_goal: 2594, water_goal_ml: 3500 });
  });

  it('gives someone under 18 the BMI alone, with no deficit', async () => {
    await open(ProfileRoute);
    await see('profile-form');
    await fillProfile('2011');
    expect(screen.queryByTestId('profile-kcal')).toBeNull();
    await press('profile-save');

    await see('plan-minor');
    shows('bmi-chip', 'BMI 22.9');
    expect(screen.queryByTestId('bmi-marker')).toBeNull();
  });

  it('shows the plan card when there is a profile', async () => {
    mockDb.setProfile();
    mockDb.settings = { water_goal_ml: 2450, calorie_goal: 2594 };
    await open(HubRoute);
    await see('health-plan');

    shows('health-plan', '2594 kcal roz');
    expect(screen.queryByTestId('health-setup')).toBeNull();
    await press('health-plan');
    expect(screen).toHavePathname('/more/health-profile');
  });
});

describe('calories and nutrition', () => {
  it('shows a week and a month of calories against the goal', async () => {
    mockDb.addMeal({ calories: 500, logged_at: '2026-12-14T08:00:00.000Z' });
    mockDb.addMeal({ calories: 300, logged_at: '2026-12-15T08:00:00.000Z' });
    await open(CaloriesRoute);
    await see('calories-tab-week');
    await press('calories-tab-week');

    await waitFor(() => shows('calories-history', 'Roz ka average 400 kcal (2 din likhe), goal 2000.'));
    expect(screen.getByTestId('calories-chart')).toBeOnTheScreen();
    await press('calories-tab-month');
    await waitFor(() => shows('calories-history', /average 400 kcal/));
  });

  it('keeps a half-typed meal while another tab is looked at', async () => {
    await open(CaloriesRoute);
    await see('meal-text');
    await type('meal-text', 'poha');
    await press('calories-tab-week');
    await press('calories-tab-today');
    expect(screen.getByTestId('meal-text').props.value).toBe('poha');
  });

  it('saves the macros typed with the calories', async () => {
    await open(CaloriesRoute);
    await see('meal-text');
    await type('meal-text', 'dal chawal');
    await press('meal-manual');
    await type('meal-calories', '400');
    await type('meal-protein_g', '14.5');
    await type('meal-fat_g', 'abc');
    expect(screen.getByTestId('meal-save')).toBeDisabled();
    await type('meal-fat_g', '6');
    await press('meal-save');

    await waitFor(() => expect(mockDb.meals).toHaveLength(1));
    expect(mockDb.meals[0]).toMatchObject({ calories: 400, protein_g: 14.5, fat_g: 6 });
    expect(mockDb.meals[0]).not.toHaveProperty('carbs_g');
  });

  it('has an empty state, with dashes and no donut', async () => {
    await open(NutritionRoute);
    await see('macro-protein');
    expect(screen.getByText('Aaj kuch log nahi hua.')).toBeOnTheScreen();
    shows('macro-protein', '— g');
    expect(screen.queryByTestId('nutrition-split')).toBeNull();
  });

  it('adds up the macros and says which meals are left out', async () => {
    mockDb.setProfile();
    mockDb.settings = { water_goal_ml: 2450, calorie_goal: 2594 };
    mockDb.addMeal({ protein_g: 42, carbs_g: 10, fat_g: 10 });
    mockDb.addMeal({ description: 'purana' });
    await open(NutritionRoute);
    await see('nutrition-split');

    await waitFor(() => shows('macro-protein', '42 g / 84 g · 50%'));
    says('nutrition-missing', /^1 khano/);
    expect(screen.getByTestId('slice-protein')).toBeOnTheScreen();
  });
});

describe('weight', () => {
  it('starts empty', async () => {
    await open(WeightRoute);
    await waitFor(() => expect(screen.getByText('Abhi koi wazan nahi likha.')).toBeOnTheScreen());
    expect(screen.queryByTestId('weight-trend')).toBeNull();
  });

  it('logs a weight, updates the profile and its targets, and shows the change', async () => {
    mockDb.setProfile();
    mockDb.settings = { water_goal_ml: 2450, calorie_goal: 2594 };
    mockDb.addWeight({ kg: 72, logged_on: '2026-12-01' });
    await open(WeightRoute);
    await see('weight-trend');
    await type('weight-kg', '70.5');
    await press('weight-save');

    await waitFor(() => shows('weight-trend', 'Pehle log se -1.5 kg.'));
    expect(mockDb.weights.at(-1)).toMatchObject({ kg: 70.5, logged_on: TODAY });
    expect(mockDb.profile?.weight_kg).toBe(70.5);
    // 705 + 1093.75 - 125 + 5 = 1678.75, x 1.55 = 2602; water 2467.5 to 2450.
    expect(mockDb.settings).toMatchObject({ calorie_goal: 2602, water_goal_ml: 2450 });
    expect(screen.getByTestId('weight-sparkline')).toBeOnTheScreen();
  });

  it('refuses a weight that cannot be', async () => {
    await open(WeightRoute);
    await see('weight-kg');
    await type('weight-kg', '5');
    expect(screen.getByTestId('weight-save')).toBeDisabled();
  });

  it('deletes softly, and Undo brings it back', async () => {
    const entry = mockDb.addWeight({ kg: 70 });
    await open(WeightRoute);
    await see(`weight-delete-${entry.id}`);
    await press(`weight-delete-${entry.id}`);

    await see('weight-undo');
    expect(entry.deleted_at).not.toBeNull();
    await press('weight-undo');
    await see(`weight-row-${entry.id}`);
    expect(entry.deleted_at).toBeNull();
  });
});

describe('workouts', () => {
  it('starts empty', async () => {
    await open(WorkoutRoute);
    await waitFor(() => expect(screen.getByText('Is hafte koi workout nahi likha.')).toBeOnTheScreen());
  });

  it('logs one, adds up today and the week, and deletes with Undo', async () => {
    mockDb.addWorkout({ minutes: 20, logged_on: '2026-12-10' });
    await open(WorkoutRoute);
    await see('workout-totals');
    await press('workout-kind-yoga');
    await type('workout-minutes', '45');
    await press('workout-save');

    await waitFor(() => shows('workout-totals', 'Aaj 45 min'));
    shows('workout-totals', 'Pichhle 7 din: 65 min');
    const added = mockDb.workouts.at(-1)!;
    expect(added).toMatchObject({ kind: 'yoga', minutes: 45, kcal_burned: null, logged_on: TODAY });

    await press(`workout-delete-${added.id}`);
    await see('workout-undo');
    await press('workout-undo');
    await waitFor(() => expect(added.deleted_at).toBeNull());
  });
});

describe('the weekly report', () => {
  it('has an empty state', async () => {
    await open(ReportsRoute);
    await waitFor(() => expect(screen.getByText('Is hafte ka kuch likha nahi.')).toBeOnTheScreen());
  });

  it('sums up the last seven days', async () => {
    mockDb.addMeal({ calories: 1500, logged_at: '2026-12-14T08:00:00.000Z' });
    mockDb.addWater({ ml: 3000, logged_at: '2026-12-15T08:00:00.000Z' });
    mockDb.addWorkout({ minutes: 30 });
    await open(ReportsRoute);
    await see('weekly-report');

    shows('report-kcal', '1500 / 2000 kcal');
    shows('report-water', '1 / 7 din');
    shows('report-protein', '— (profile bharo)');
    shows('report-workout', '30 min');
  });
});

it('changes the water goal on the Paani screen', async () => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await open(WaterRoute);
  await see('water-goal-edit');
  await press('water-goal-edit');
  await type('water-goal-ml', '2500');
  await act(async () => void press('water-goal-save'));

  await waitFor(() => shows('water-summary', '2500 ml ka 0%'));
  expect(mockDb.settings).toMatchObject({ water_goal_ml: 2500, calorie_goal: 2000 });
});
