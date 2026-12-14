/** The five topics under More > Learn. */
import {
  BookOpenIcon,
  BrainIcon,
  BriefcaseIcon,
  CoinsIcon,
  CpuIcon,
  FlaskIcon,
  GraduationCapIcon,
  HeartbeatIcon,
  LightbulbIcon,
  LightningIcon,
  RepeatIcon,
  type Icon,
} from '@/components/ui/icons';
import type { Tone } from '@/theme/theme';

export const TOPICS = [
  { id: 'productivity', label: 'Productivity', icon: LightningIcon, tone: 'focus' },
  { id: 'study', label: 'Study', icon: GraduationCapIcon, tone: 'learn' },
  { id: 'habits', label: 'Habits', icon: RepeatIcon, tone: 'habits' },
  { id: 'mindset', label: 'Mindset', icon: BrainIcon, tone: 'water' },
  { id: 'career', label: 'Career', icon: BriefcaseIcon, tone: 'money' },
] as const satisfies readonly { id: string; label: string; icon: Icon; tone: Tone }[];

export type TopicId = (typeof TOPICS)[number]['id'];

const BY_WORD: [RegExp, Icon][] = [
  [/tech|\bai\b|computer|code|internet/i, CpuIcon],
  [/money|paisa|financ|invest|bank|tax/i, CoinsIcon],
  [/health|sehat|body|food|sleep|fitness/i, HeartbeatIcon],
  [/product|habit|focus|time/i, LightningIcon],
  [/science|space|vigyan|nature/i, FlaskIcon],
  [/history|book|language/i, BookOpenIcon],
  [/stud|padh|learn|exam/i, GraduationCapIcon],
  [/mind|soch/i, BrainIcon],
  [/career|\bjob|interview/i, BriefcaseIcon],
];

/** The picture for whatever topic the AI named. */
export const topicIcon = (topic: string): Icon =>
  BY_WORD.find(([pattern]) => pattern.test(topic))?.[1] ?? LightbulbIcon;

