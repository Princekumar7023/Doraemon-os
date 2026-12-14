import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { TintedCard } from '@/components/ui/TintedCard';
import { INDIAN_BMI_NOTE, MINOR_NOTE, type Plan, type Profile } from '@/lib/nutrition';
import { color, radius, semantic, size, space, stroke, tint, type Tone } from '@/theme/theme';

import { Disclaimer, Page } from './parts';
import { ACTIVITY_LABEL, GOAL_LABEL, ProfileForm } from './ProfileForm';
import { useTargets } from './useDay';

export function ProfileScreen() {
  const { profile, plan, kcal, water, macros } = useTargets();
  const [editing, setEditing] = useState(false);

  if (profile.data === undefined) {
    return (
      <Page>
        {profile.isError ? (
          <EmptyState
            mascot="sleepy"
            title="Profile load nahi hua."
            action={<Button testID="health-retry" variant="ghost" label="Phir try karo" onPress={() => void profile.refetch()} />}
          />
        ) : (
          <Skeleton testID="health-loading" />
        )}
      </Page>
    );
  }

  const saved = profile.data;
  if (!saved || !plan || editing) {
    return (
      <Page>
        <View style={styles.inset}>
          <AppText variant="heading" accessibilityRole="header">
            {saved ? 'Profile badlo' : 'Apna health profile banao'}
          </AppText>
          <ProfileForm
            profile={saved}
            onSaved={() => setEditing(false)}
            onCancel={saved ? () => setEditing(false) : undefined}
          />
        </View>
        <Disclaimer />
      </Page>
    );
  }

  return (
    <Page>
      <BodyCard profile={saved} plan={plan} />
      <TintedCard tone="health" testID="plan-card" containerStyle={styles.card}>
        <AppText variant="heading" accessibilityRole="header">
          Tumhara plan
        </AppText>
        <AppText variant="title" tone="coral">{`${kcal ?? '—'} kcal`}</AppText>
        {macros && (
          <AppText testID="plan-macros" variant="strong">
            {`Protein ${macros.protein} g · Carbs ${macros.carbs} g · Fat ${macros.fat} g`}
          </AppText>
        )}
        {macros && (
          <AppText variant="label" tone="text2">{`Fibre ${macros.fibre} g · Paani ${water ?? plan.waterMl} ml`}</AppText>
        )}
        <AppText variant="caption" tone="text2">
          {`BMR ${plan.bmr} kcal · din bhar ka kharch ${plan.tdee} kcal`}
        </AppText>
        <AppText variant="caption" tone="text2">
          {`${ACTIVITY_LABEL[saved.activity]} · ${GOAL_LABEL[saved.goal]}`}
        </AppText>
        {plan.minor && (
          <AppText testID="plan-minor" variant="label">
            {MINOR_NOTE}
          </AppText>
        )}
      </TintedCard>
      <View style={styles.button}>
        <Button testID="profile-edit" variant="ghost" label="Profile badlo" onPress={() => setEditing(true)} />
      </View>
      <Disclaimer />
    </Page>
  );
}

export const BMI_TONE: Record<string, Tone> = {
  Underweight: 'warning',
  Normal: 'good',
  Overweight: 'warning',
  Obese: 'danger',
};

/** The bar runs from BMI 15 to 40; its bands are the WHO ones. */
const BMI_FROM = 15;
const BMI_TO = 40;
const BANDS: { from: number; to: number; tone: Tone }[] = [
  { from: BMI_FROM, to: 18.5, tone: 'warning' },
  { from: 18.5, to: 25, tone: 'good' },
  { from: 25, to: 30, tone: 'warning' },
  { from: 30, to: BMI_TO, tone: 'danger' },
];

export function BmiChip({ plan }: { plan: Plan }) {
  const tone = plan.category ? BMI_TONE[plan.category] : 'health';
  return (
    <View testID="bmi-chip" style={[styles.chip, { backgroundColor: tint[tone].fill, borderColor: semantic[tone] }]}>
      <AppText variant="label">{`BMI ${plan.bmi}${plan.category ? ` · ${plan.category}` : ''}`}</AppText>
    </View>
  );
}

function BodyCard({ profile, plan }: { profile: Profile; plan: Plan }) {
  const at = Math.min(100, Math.max(0, ((plan.bmi - BMI_FROM) / (BMI_TO - BMI_FROM)) * 100));
  return (
    <TintedCard tone="health" testID="body-card" containerStyle={styles.card}>
      <AppText variant="heading" accessibilityRole="header">
        Tumhara health profile
      </AppText>
      <View style={styles.figures}>
        {[
          ['Wazan', `${profile.weight_kg} kg`],
          ['Height', `${profile.height_cm} cm`],
          ['Umar', `${plan.age} saal`],
        ].map(([label, value]) => (
          <View key={label} style={styles.figure}>
            <AppText variant="caption" tone="text2">
              {label}
            </AppText>
            <AppText variant="amount">{value}</AppText>
          </View>
        ))}
      </View>
      <BmiChip plan={plan} />
      {plan.minor ? (
        <AppText variant="caption" tone="text2">
          18 se kam umar mein adult BMI categories lagoo nahi hoti.
        </AppText>
      ) : (
        <>
          <View accessible accessibilityLabel={`BMI ${plan.bmi}, ${plan.category}`} style={styles.marker}>
            <View style={styles.bands}>
              {BANDS.map((band) => (
                <View
                  key={band.from}
                  style={{ flex: band.to - band.from, backgroundColor: semantic[band.tone] }}
                />
              ))}
            </View>
            <View testID="bmi-marker" style={[styles.needle, { left: `${at}%` }]} />
          </View>
          <AppText variant="caption" tone="text2">
            18.5 se 24.9 normal
          </AppText>
          <AppText testID="bmi-note" variant="caption" tone="text2">
            {INDIAN_BMI_NOTE}
          </AppText>
        </>
      )}
    </TintedCard>
  );
}

const styles = StyleSheet.create({
  inset: { paddingHorizontal: space.xl, gap: space.sm },
  card: { marginHorizontal: space.xl },
  button: { paddingHorizontal: space.xl, alignItems: 'flex-start' },
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  figure: { gap: space.xs },
  chip: {
    alignSelf: 'flex-start',
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    borderWidth: stroke.divider,
  },
  marker: { height: size.marker.height, justifyContent: 'center' },
  bands: { flexDirection: 'row', height: size.marker.bar, borderRadius: radius.pill, overflow: 'hidden' },
  needle: {
    position: 'absolute',
    width: size.marker.width,
    height: size.marker.height,
    marginLeft: -size.marker.width / 2,
    borderRadius: radius.pill,
    backgroundColor: color.text,
  },
});
