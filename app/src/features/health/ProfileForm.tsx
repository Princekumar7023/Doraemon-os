import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/lib/auth';
import { failureText } from '@/lib/errors';
import { ADULT_AGE, ageOn, MINOR_NOTE, type Profile } from '@/lib/nutrition';
import { useToday } from '@/lib/useToday';
import { space } from '@/theme/theme';

import { useSaveProfile } from './body-queries';
import { ACTIVITIES, checkProfile, GOALS, SEXES, type ProfileDraft } from './validators';

export const SEX_LABEL = { male: 'Male', female: 'Female' } as const;
export const ACTIVITY_LABEL = {
  sedentary: 'Baithe rehna',
  light: 'Halka',
  moderate: 'Theek-thaak',
  active: 'Active',
  very_active: 'Bahut active',
} as const;
export const GOAL_LABEL = { lose: 'Wazan ghatana', maintain: 'Wahi rakhna', gain: 'Wazan badhana' } as const;

const draftOf = (profile: Profile | null): ProfileDraft => ({
  sex: profile?.sex ?? null,
  birthYear: profile ? String(profile.birth_year) : '',
  height: profile ? String(profile.height_cm) : '',
  weight: profile ? String(profile.weight_kg) : '',
  activity: profile?.activity ?? null,
  goal: profile?.goal ?? null,
  kcal: profile?.kcal_override == null ? '' : String(profile.kcal_override),
});

type Props = {
  /** The saved profile, or null the first time. */
  profile: Profile | null;
  onSaved: () => void;
  onCancel?: () => void;
};

/** The six questions the plan is worked out from, and an optional calorie target of one's own. */
export function ProfileForm({ profile, onSaved, onCancel }: Props) {
  const today = useToday();
  const userId = useAuth().session?.user.id;
  const save = useSaveProfile();
  const [draft, setDraft] = useState(() => draftOf(profile));
  const [problem, setProblem] = useState<string | null>(null);
  // Set before React re-renders, so a second tap on Save is ignored.
  const saving = useRef(false);

  const change = (patch: Partial<ProfileDraft>) => {
    setProblem(null);
    setDraft((current) => ({ ...current, ...patch }));
  };
  const birth = /^\d{4}$/.test(draft.birthYear.trim()) ? Number(draft.birthYear) : null;
  const minor = birth !== null && ageOn(birth, today) < ADULT_AGE;

  const submit = () => {
    if (saving.current || !userId) return;
    const checked = checkProfile(draft, today);
    if (!checked.profile) {
      setProblem(checked.problem);
      return;
    }
    saving.current = true;
    save.mutate(
      { userId, profile: checked.profile, previous: profile },
      {
        onSuccess: onSaved,
        onSettled: () => {
          saving.current = false;
        },
      },
    );
  };

  const number = (
    testID: string,
    label: string,
    value: string,
    key: 'birthYear' | 'height' | 'weight' | 'kcal',
    max: number,
    placeholder?: string,
  ) => (
    <View style={styles.field}>
      <AppText variant="label" tone="text2">
        {label}
      </AppText>
      <Input
        testID={testID}
        accessibilityLabel={label}
        value={value}
        onChangeText={(text) => change({ [key]: text })}
        editable={!save.isPending}
        keyboardType="decimal-pad"
        maxLength={max}
        placeholder={placeholder}
      />
    </View>
  );

  return (
    <View testID="profile-form" style={styles.form}>
      <AppText variant="label" tone="text2">
        Sex
      </AppText>
      <View style={styles.chips}>
        {SEXES.map((sex) => (
          <Chip
            key={sex}
            testID={`profile-sex-${sex}`}
            accessibilityRole="radio"
            label={SEX_LABEL[sex]}
            selected={draft.sex === sex}
            onPress={() => change({ sex })}
          />
        ))}
      </View>
      <View style={styles.row}>
        {number('profile-birth-year', 'Janam ka saal', draft.birthYear, 'birthYear', 4, '2003')}
        {number('profile-height', 'Height (cm)', draft.height, 'height', 5)}
        {number('profile-weight', 'Wazan (kg)', draft.weight, 'weight', 5)}
      </View>
      <AppText variant="label" tone="text2">
        Din bhar ki activity
      </AppText>
      <View style={styles.chips}>
        {ACTIVITIES.map((activity) => (
          <Chip
            key={activity}
            testID={`profile-activity-${activity}`}
            accessibilityRole="radio"
            label={ACTIVITY_LABEL[activity]}
            selected={draft.activity === activity}
            onPress={() => change({ activity })}
          />
        ))}
      </View>
      <AppText variant="label" tone="text2">
        Goal
      </AppText>
      <View style={styles.chips}>
        {GOALS.map((goal) => (
          <Chip
            key={goal}
            testID={`profile-goal-${goal}`}
            accessibilityRole="radio"
            label={GOAL_LABEL[goal]}
            selected={draft.goal === goal}
            onPress={() => change({ goal })}
          />
        ))}
      </View>
      {minor ? (
        <AppText testID="profile-minor" variant="label">
          {MINOR_NOTE}
        </AppText>
      ) : (
        number('profile-kcal', 'Apna calorie target (optional)', draft.kcal, 'kcal', 4, 'Khali = app nikalega')
      )}
      {problem && (
        <Banner testID="profile-problem" flush>
          {problem}
        </Banner>
      )}
      {save.isError && (
        <Banner testID="profile-error" flush>
          {failureText(
            save.error,
            'Profile save nahi hua. Jo likha woh safe hai.',
            'Profile save nahi hua. Internet check karke Save dabao.',
          )}
        </Banner>
      )}
      <View style={styles.row}>
        <Button
          testID="profile-save"
          label={save.isPending ? 'Saving…' : 'Plan banao'}
          disabled={save.isPending || !userId}
          busy={save.isPending}
          onPress={submit}
          style={styles.fill}
        />
        {onCancel && (
          <Button testID="profile-cancel" variant="ghost" label="Cancel" disabled={save.isPending} onPress={onCancel} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  form: { gap: space.sm },
  field: { flexGrow: 1, flexBasis: '28%', gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
