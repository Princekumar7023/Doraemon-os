/**
 * In-memory stand-in for `supabase.from(...)` for `water_logs`, `meal_logs`, `user_settings`,
 * `health_profiles`, `weight_logs` and `workout_logs`, covering only the calls the app makes. It enforces the database's columns, check constraints and
 * defaults (supabase/migrations), so a row the real table would refuse fails here too. A hard
 * delete throws, so any test would catch one.
 */
export type FakeWater = {
  id: string;
  ml: number;
  logged_at: string;
  deleted_at: string | null;
};
export type FakeMeal = {
  id: string;
  description: string;
  calories: number;
  estimated: boolean;
  logged_at: string;
  deleted_at: string | null;
  items?: unknown;
  protein_g?: number | null;
  carbs_g?: number | null;
  fat_g?: number | null;
  fibre_g?: number | null;
};
export type FakeProfile = {
  sex: string;
  birth_year: number;
  height_cm: number;
  weight_kg: number;
  activity: string;
  goal: string;
  kcal_override: number | null;
  deleted_at: string | null;
};
export type FakeWeight = { id: string; kg: number; logged_on: string; note: string | null; created_at: string; deleted_at: string | null };
export type FakeWorkout = {
  id: string;
  kind: string;
  minutes: number;
  kcal_burned: number | null;
  logged_on: string;
  created_at: string;
  deleted_at: string | null;
};
export type FakeSettings = {
  water_goal_ml: number;
  calorie_goal: number;
  task_reminders?: boolean;
  briefing_reminder?: boolean;
  water_reminders?: boolean;
  budget_alerts?: boolean;
  briefing_time?: string;
};

/** The database's defaults for the reminder columns, for a settings row that does not set them. */
const REMINDER_DEFAULTS = {
  task_reminders: true,
  briefing_reminder: true,
  water_reminders: true,
  budget_alerts: true,
  briefing_time: '08:00',
};
const SWITCHES = ['task_reminders', 'briefing_reminder', 'water_reminders', 'budget_alerts'];

type Name = 'water_logs' | 'meal_logs' | 'user_settings' | 'health_profiles' | 'weight_logs' | 'workout_logs';
const MACROS = ['protein_g', 'carbs_g', 'fat_g', 'fibre_g'];
/** Today in India, the database's default for `logged_on`. */
const indiaDay = () => new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
type Row = Record<string, unknown>;
type Op = 'select' | 'upsert' | 'update';
type Call = { table: Name; op: Op; payload?: unknown };
type Failure = { message: string; code?: string };

/** The signed-in user of the settings row. */
export const FAKE_USER_ID = 'user-1';
/** The only settings columns this role may update (the column grants in supabase/migrations). */
const SETTINGS_WRITABLE = ['water_goal_ml', 'calorie_goal', 'briefing_time', ...SWITCHES];

const COLUMNS: Record<Name, string[]> = {
  water_logs: ['id', 'user_id', 'ml', 'logged_at', 'created_at', 'deleted_at'],
  meal_logs: ['id', 'user_id', 'description', 'calories', 'estimated', 'logged_at', 'created_at', 'deleted_at', 'items', ...MACROS],
  health_profiles: ['user_id', 'sex', 'birth_year', 'height_cm', 'weight_kg', 'activity', 'goal', 'kcal_override', 'created_at', 'updated_at', 'deleted_at'],
  weight_logs: ['id', 'user_id', 'kg', 'logged_on', 'note', 'created_at', 'updated_at', 'deleted_at'],
  workout_logs: ['id', 'user_id', 'kind', 'minutes', 'kcal_burned', 'logged_on', 'created_at', 'updated_at', 'deleted_at'],
  user_settings: ['user_id', 'water_goal_ml', 'calorie_goal', ...Object.keys(REMINDER_DEFAULTS)],
};

const wholeIn = (value: unknown, min: number, max: number) =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

function violation(table: Name, row: Row): string | null {
  const unknown = Object.keys(row).find((column) => !COLUMNS[table].includes(column));
  if (unknown) return `column ${unknown} does not exist`;
  if (table === 'water_logs' && !wholeIn(row.ml, 1, 5000)) return 'water_logs_ml_check';
  if (table === 'meal_logs') {
    const description = typeof row.description === 'string' ? row.description : '';
    const length = [...description.replace(/^ +| +$/g, '')].length;
    if (length < 1 || length > 1000) return 'meal_logs_description_check';
    if (!wholeIn(row.calories, 0, 20000)) return 'meal_logs_calories_check';
    const items = row.items as unknown[] | null | undefined;
    if (items != null && !(Array.isArray(items) && items.length >= 1 && items.length <= 30)) {
      return 'meal_logs_items_check';
    }
    for (const macro of MACROS) {
      const grams = row[macro];
      if (grams != null && !(typeof grams === 'number' && grams >= 0 && grams <= 2000)) return `meal_logs_${macro}_check`;
    }
  }
  const between = (value: unknown, min: number, max: number) => typeof value === 'number' && value >= min && value <= max;
  if (table === 'health_profiles') {
    if (row.sex !== 'male' && row.sex !== 'female') return 'health_profiles_sex_check';
    if (!wholeIn(row.birth_year, 1900, 2100)) return 'health_profiles_birth_year_check';
    if (!between(row.height_cm, 50, 272)) return 'health_profiles_height_cm_check';
    if (!between(row.weight_kg, 2, 500)) return 'health_profiles_weight_kg_check';
    if (!['sedentary', 'light', 'moderate', 'active', 'very_active'].includes(row.activity as string)) return 'health_profiles_activity_check';
    if (!['lose', 'maintain', 'gain'].includes(row.goal as string)) return 'health_profiles_goal_check';
    if (row.kcal_override != null && !wholeIn(row.kcal_override, 1, 20000)) return 'health_profiles_kcal_override_check';
  }
  if (table === 'weight_logs' && !between(row.kg, 2, 500)) return 'weight_logs_kg_check';
  if (table === 'workout_logs') {
    if (!['walk', 'run', 'gym', 'yoga', 'cycle', 'other'].includes(row.kind as string)) return 'workout_logs_kind_check';
    if (!wholeIn(row.minutes, 1, 1440)) return 'workout_logs_minutes_check';
    if (row.kcal_burned != null && !wholeIn(row.kcal_burned, 0, 10000)) return 'workout_logs_kcal_burned_check';
  }
  return null;
}

export function createFakeHealthTables() {
  let nextId = 0;
  const db = {
    water: [] as FakeWater[],
    meals: [] as FakeMeal[],
    profile: null as FakeProfile | null,
    weights: [] as FakeWeight[],
    workouts: [] as FakeWorkout[],
    settings: null as FakeSettings | null,
    calls: [] as Call[],
    /** Every `eq` filter asked for, as [column, value]. */
    filtered: [] as [string, unknown][],
    /** Set to make every request fail, as it does when the phone is offline. */
    error: null as Failure | null,
    /** Tables whose requests fail. */
    failing: new Set<Name>(),
    /** Set to answer like a database where the `items` migration has not been applied. */
    noItemsColumn: false,
    /** Set to lose the answer of the next write after the server has already applied it. */
    loseNextReply: false,

    addWater(row: Partial<FakeWater> = {}): FakeWater {
      const full = {
        id: `water-${++nextId}`,
        ml: 250,
        logged_at: new Date().toISOString(),
        deleted_at: null,
        ...row,
      };
      db.water.push(full);
      return full;
    },

    addMeal(row: Partial<FakeMeal> = {}): FakeMeal {
      const full = {
        id: `meal-${++nextId}`,
        description: 'meal',
        calories: 100,
        estimated: true,
        logged_at: new Date().toISOString(),
        deleted_at: null,
        ...row,
      };
      db.meals.push(full);
      return full;
    },

    setProfile(row: Partial<FakeProfile> = {}): FakeProfile {
      db.profile = {
        sex: 'male',
        birth_year: 2001,
        height_cm: 175,
        weight_kg: 70,
        activity: 'moderate',
        goal: 'maintain',
        kcal_override: null,
        deleted_at: null,
        ...row,
      };
      return db.profile;
    },

    addWeight(row: Partial<FakeWeight> = {}): FakeWeight {
      const full = {
        id: `weight-${++nextId}`,
        kg: 70,
        logged_on: indiaDay(),
        note: null,
        created_at: new Date().toISOString(),
        deleted_at: null,
        ...row,
      };
      db.weights.push(full);
      return full;
    },

    addWorkout(row: Partial<FakeWorkout> = {}): FakeWorkout {
      const full = {
        id: `workout-${++nextId}`,
        kind: 'walk',
        minutes: 30,
        kcal_burned: null,
        logged_on: indiaDay(),
        created_at: new Date().toISOString(),
        deleted_at: null,
        ...row,
      };
      db.workouts.push(full);
      return full;
    },

    reset() {
      db.profile = null;
      db.weights = [];
      db.workouts = [];
      db.water = [];
      db.meals = [];
      db.settings = { water_goal_ml: 3000, calorie_goal: 2000 };
      db.calls = [];
      db.filtered = [];
      db.error = null;
      db.failing = new Set();
      db.noItemsColumn = false;
      db.loseNextReply = false;
      nextId = 0;
    },

    writes: () => db.calls.filter((call) => call.op !== 'select'),

    from(name: string) {
      if (!(name in COLUMNS)) throw new Error(`Unexpected table: ${name}`);
      const table = name as Name;
      const call: Call = { table, op: 'select' };
      const filters: ((row: Row) => boolean)[] = [];
      let single: 'single' | 'maybe' | null = null;
      let selected: string[] | null = null;
      let limit = Infinity;
      const orders: { column: string; ascending: boolean }[] = [];

      const rows = (): Row[] => {
        if (table === 'water_logs') return db.water;
        if (table === 'meal_logs') return db.meals;
        if (table === 'weight_logs') return db.weights;
        if (table === 'workout_logs') return db.workouts;
        if (table === 'health_profiles') return db.profile ? [db.profile] : [];
        return db.settings ? [{ ...REMINDER_DEFAULTS, ...db.settings, user_id: FAKE_USER_ID }] : [];
      };

      const run = (): { data: unknown; error: Failure | null } => {
        db.calls.push(call);
        if (db.error) return { data: null, error: db.error };
        if (db.failing.has(table)) return { data: null, error: { message: 'failed' } };

        let found: Row[];
        if (call.op === 'upsert') {
          if (table === 'user_settings') return { data: null, error: { message: 'not allowed' } };
          if (db.noItemsColumn && 'items' in (call.payload as Row)) {
            const message = "Could not find the 'items' column of 'meal_logs' in the schema cache";
            return { data: null, error: { message, code: 'PGRST204' } };
          }
          const incoming = call.payload as Row & { id: string };
          const old = table === 'health_profiles' ? rows()[0] : rows().find((row) => row.id === incoming.id);
          const defaults: Row =
            table === 'water_logs' || table === 'meal_logs'
              ? { logged_at: new Date().toISOString(), deleted_at: null }
              : { deleted_at: null };
          if (table === 'meal_logs') defaults.estimated = true;
          if (table === 'weight_logs') Object.assign(defaults, { logged_on: indiaDay(), note: null, created_at: new Date().toISOString() });
          if (table === 'workout_logs') Object.assign(defaults, { logged_on: indiaDay(), kcal_burned: null, created_at: new Date().toISOString() });
          if (table === 'health_profiles') defaults.kcal_override = null;
          const merged: Row = { ...defaults, ...old, ...incoming };
          const bad = violation(table, merged);
          if (bad) return { data: null, error: { message: bad } };
          if (old) Object.assign(old, merged);
          else if (table === 'health_profiles') db.profile = merged as unknown as FakeProfile;
          else rows().push(merged);
          found = [merged];
        } else {
          found = rows().filter((row) => filters.every((matches) => matches(row)));
          if (call.op === 'update' && table === 'user_settings') {
            const patch = call.payload as Row;
            if (Object.keys(patch).some((column) => !SETTINGS_WRITABLE.includes(column))) {
              return { data: null, error: { message: 'permission denied', code: '42501' } };
            }
            const bad = Object.entries(patch).some(([column, value]) => {
              if (SWITCHES.includes(column)) return typeof value !== 'boolean';
              if (column === 'briefing_time') return !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(String(value));
              return !wholeIn(value, 1, 20000);
            });
            if (bad) {
              return { data: null, error: { message: 'user_settings_check', code: '23514' } };
            }
            if (found.length) Object.assign(db.settings!, patch);
            found = found.map((row) => ({ ...row, ...patch }));
          } else if (call.op === 'update') {
            const patch = call.payload as Row;
            const bad = found.map((row) => violation(table, { ...row, ...patch })).find(Boolean);
            if (bad) return { data: null, error: { message: bad } };
            found.forEach((row) => {
              // The database's trigger: new calories without new macros or items clear the old ones.
              if (table === 'meal_logs' && 'calories' in patch && patch.calories !== row.calories) {
                if (!('items' in patch) && 'items' in row) row.items = null;
                if (!MACROS.some((macro) => macro in patch)) {
                  for (const macro of MACROS) if (macro in row) row[macro] = null;
                }
              }
              Object.assign(row, patch);
            });
          }
          if (call.op === 'select' && orders.length) {
            found = [...found].sort((a, b) => {
              for (const { column, ascending } of orders) {
                const by = String(a[column]).localeCompare(String(b[column])) * (ascending ? 1 : -1);
                if (by !== 0) return by;
              }
              return 0;
            });
          }
        }

        if (call.op !== 'select' && db.loseNextReply) {
          db.loseNextReply = false;
          return { data: null, error: { message: 'connection lost' } };
        }

        const data = found.slice(0, limit).map((row) => {
          const answer = { ...row };
          // Only the columns asked for, as the server answers; `user_id` is only filtered on.
          if (table === 'user_settings') {
            for (const column of Object.keys(answer)) {
              if (column === 'user_id' || (selected && !selected.includes(column))) delete answer[column];
            }
          }
          return answer;
        });
        if (!single) return { data, error: null };
        if (data.length === 0 && single === 'maybe') return { data: null, error: null };
        return data.length === 1
          ? { data: data[0], error: null }
          : { data: null, error: { message: 'no rows' } };
      };

      const known = (column: string) => {
        if (!COLUMNS[table].includes(column)) throw new Error(`Unknown column: ${column}`);
      };
      const where = (column: string, matches: (value: unknown) => boolean) => {
        known(column);
        filters.push((row) => matches(row[column]));
        return query;
      };
      const query = {
        select(columns = '*') {
          if (columns !== '*') {
            selected = columns.split(',').map((column) => column.trim());
            selected.forEach(known);
          }
          return query;
        },
        upsert(payload: unknown, options?: { onConflict?: string }) {
          const key = table === 'health_profiles' ? 'user_id' : 'id';
          if (options?.onConflict !== key) throw new Error(`upsert must be on ${key}`);
          call.op = 'upsert';
          call.payload = payload;
          return query;
        },
        insert(): never {
          throw new Error('Use upsert on id, so that a retry cannot save twice');
        },
        update(payload: Row) {
          Object.keys(payload).forEach(known);
          call.op = 'update';
          call.payload = payload;
          return query;
        },
        delete(): never {
          throw new Error('Hard delete is not allowed: set deleted_at instead');
        },
        eq: (column: string, value: unknown) => {
          db.filtered.push([column, value]);
          return where(column, (v) => v === value);
        },
        is: (column: string, value: unknown) => where(column, (v) => v === value),
        gte: (column: string, value: string) =>
          where(column, (v) => Date.parse(v as string) >= Date.parse(value)),
        lt: (column: string, value: string) =>
          where(column, (v) => Date.parse(v as string) < Date.parse(value)),
        order(column: string, options?: { ascending?: boolean }) {
          known(column);
          orders.push({ column, ascending: options?.ascending ?? true });
          return query;
        },
        limit(count: number) {
          limit = count;
          return query;
        },
        single() {
          single = 'single';
          return query;
        },
        maybeSingle() {
          single = 'maybe';
          return query;
        },
        then<A, B>(
          resolve: (value: ReturnType<typeof run>) => A,
          reject?: (reason: unknown) => B,
        ) {
          return Promise.resolve().then(run).then(resolve, reject);
        },
      };
      return query;
    },
  };
  db.reset();
  return db;
}
