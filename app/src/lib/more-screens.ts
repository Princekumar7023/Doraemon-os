// The screens under the More tab. Each file in app/more/ has one entry here.
export const MORE_SCREENS = [
  { name: 'notes', title: 'Notes', href: '/more/notes' },
  { name: 'health', title: 'Health', href: '/more/health' },
  { name: 'habits', title: 'Habits', href: '/more/habits' },
  { name: 'focus', title: 'Focus', href: '/more/focus' },
  { name: 'learn', title: 'Learn', href: '/more/learn' },
  { name: 'news', title: 'News', href: '/more/news' },
  { name: 'suggestions', title: 'Suggestions', href: '/more/suggestions' },
  { name: 'settings', title: 'Settings', href: '/more/settings' },
] as const;

/** Screens reached from another one, not listed under More. */
export const HEALTH_SCREENS = [
  { name: 'calories', title: 'Calories', href: '/more/calories' },
  { name: 'nutrition', title: 'Nutrition', href: '/more/nutrition' },
  { name: 'water', title: 'Paani', href: '/more/water' },
  { name: 'workout', title: 'Workout', href: '/more/workout' },
  { name: 'weight', title: 'Weight', href: '/more/weight' },
  { name: 'health-reports', title: 'Reports', href: '/more/health-reports' },
  { name: 'health-profile', title: 'Health profile', href: '/more/health-profile' },
] as const;
