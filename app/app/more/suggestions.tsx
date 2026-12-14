import { UpcomingEvents } from '@/features/google/UpcomingEvents';
import { checkMail } from '@/features/google/GoogleSync';
import { GoogleBanner } from '@/features/google/GoogleBanner';
import { useUpcomingEvents } from '@/features/google/calendar';
import { SuggestionsScreen } from '@/features/suggestions/SuggestionsScreen';
import { useToday } from '@/lib/useToday';

export default function Suggestions() {
  const today = useToday();
  const calendar = useUpcomingEvents(today);
  return (
    <SuggestionsScreen
      events={calendar.events}
      header={<GoogleBanner />}
      footer={<UpcomingEvents today={today} calendar={calendar} />}
      onRefresh={async () => {
        await checkMail();
        if (calendar.connected) await calendar.refetch();
      }}
    />
  );
}
