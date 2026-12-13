import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';

/** Stands in for a screen that a later task builds. */
export function Placeholder({ title }: { title: string }) {
  return (
    <Screen topInset={false}>
      <EmptyState mascot="sleepy" title={`${title} abhi ban raha hai.`} />
    </Screen>
  );
}
