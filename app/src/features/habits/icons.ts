/** The twelve icons a habit can have. The database stores the key. */
import {
  BarbellIcon,
  BicycleIcon,
  BookOpenIcon,
  BrainIcon,
  DropIcon,
  LeafIcon,
  MoonIcon,
  MusicNotesIcon,
  NotePencilIcon,
  PersonSimpleRunIcon,
  PillIcon,
  SunHorizonIcon,
  type Icon,
} from '@/components/ui/icons';

export const HABIT_ICONS: { key: string; label: string; icon: Icon }[] = [
  { key: 'barbell', label: 'Kasrat', icon: BarbellIcon },
  { key: 'run', label: 'Daud', icon: PersonSimpleRunIcon },
  { key: 'cycle', label: 'Cycle', icon: BicycleIcon },
  { key: 'water', label: 'Paani', icon: DropIcon },
  { key: 'food', label: 'Khana', icon: LeafIcon },
  { key: 'pill', label: 'Dawai', icon: PillIcon },
  { key: 'sleep', label: 'Neend', icon: MoonIcon },
  { key: 'morning', label: 'Subah', icon: SunHorizonIcon },
  { key: 'read', label: 'Padhai', icon: BookOpenIcon },
  { key: 'write', label: 'Likhna', icon: NotePencilIcon },
  { key: 'mind', label: 'Dhyan', icon: BrainIcon },
  { key: 'music', label: 'Music', icon: MusicNotesIcon },
];

export const habitIcon = (key: string): Icon =>
  (HABIT_ICONS.find((one) => one.key === key) ?? HABIT_ICONS[0]).icon;
