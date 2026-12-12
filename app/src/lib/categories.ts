// The database checks the same lists (supabase/migrations); change both together.
export const CATEGORIES = {
  expense: [
    'Food',
    'Transport',
    'Bills',
    'Shopping',
    'Health',
    'Education',
    'Entertainment',
    'Rent',
    'Savings',
    'Other',
  ],
  income: ['Salary', 'Freelance', 'Gift', 'Other'],
} as const;
