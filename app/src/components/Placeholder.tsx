import { EmptyState } from '@/components/ui/EmptyState';
import type { Mood } from '@/components/ui/Mascot';
import { Screen } from '@/components/ui/Screen';

type Props = {
  title: string;
  mascot?: Mood;
  /** A tab has no navigation header, so it draws its own heading. */
  tab?: boolean;
};

/** Stands in for a screen that a later task builds. */
export function Placeholder({ title, mascot = 'sleepy', tab = false }: Props) {
  return (
    <Screen title={tab ? title : undefined} topInset={tab}>
      <EmptyState mascot={mascot} title={`${title} abhi ban raha hai.`} />
    </Screen>
  );
}
