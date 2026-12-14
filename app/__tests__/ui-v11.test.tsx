/** The V1.1 shared pieces: tinted cards, stat cards, chips, the week strip and the scenes. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { Chip } from '@/components/ui/Chip';
import { CheckCircleIcon } from '@/components/ui/icons';
import { MacroBar } from '@/components/ui/MacroBar';
import { SceneHeader } from '@/components/ui/Scenes';
import { StatCard } from '@/components/ui/StatCard';
import { TintedCard } from '@/components/ui/TintedCard';
import { WeekStrip } from '@/components/ui/WeekStrip';
import { tint } from '@/theme/theme';

jest.setTimeout(30_000);

it('tints a card with its category, edge and fill', async () => {
  await render(
    <TintedCard tone="money" testID="card">
      <Text>inside</Text>
    </TintedCard>,
  );
  const look = StyleSheet.flatten(screen.getByTestId('card').props.style);
  expect(look).toMatchObject({ backgroundColor: tint.money.fill, borderColor: tint.money.border, borderWidth: 1 });
});

it('shows a stat with its bar and opens on tap', async () => {
  const onPress = jest.fn();
  await render(
    <StatCard
      tone="tasks"
      icon={CheckCircleIcon}
      value="3"
      label="Kaam baaki"
      percent={140}
      testID="stat"
      accessibilityLabel="3 kaam baaki"
      onPress={onPress}
    />,
  );
  expect(screen.getByText('3')).toBeOnTheScreen();
  expect(screen.getByTestId('stat-bar', { includeHiddenElements: true }).props.accessibilityValue.now).toBe(100);
  await fireEvent.press(screen.getByTestId('stat'));
  expect(onPress).toHaveBeenCalled();
});

it('shows a badge only when something waits', async () => {
  const { rerender } = await render(<Chip testID="chip" label="Suggestions" tone="news" badge={2} onPress={() => {}} />);
  expect(screen.getByTestId('chip-badge')).toBeOnTheScreen();
  expect(screen.getByTestId('chip').props.accessibilityState.selected).toBeUndefined();
  await rerender(<Chip testID="chip" label="Suggestions" tone="news" badge={0} onPress={() => {}} />);
  expect(screen.queryByTestId('chip-badge')).toBeNull();
});

it('picks a day of the week and says which is chosen', async () => {
  const pick = jest.fn();
  const day = (value: string, name: string, today: boolean) => ({
    day: value,
    name,
    date: Number(value.slice(8)),
    today,
    selected: today,
    label: name,
  });
  await render(
    <WeekStrip testID="week" onPick={pick} days={[day('2026-12-14', 'Mon', true), day('2026-12-15', 'Tue', false)]} />,
  );
  expect(screen.getByTestId('week-2026-12-14').props.accessibilityState.selected).toBe(true);
  await fireEvent.press(screen.getByTestId('week-2026-12-15'));
  expect(pick).toHaveBeenCalledWith('2026-12-15');
});

it.each([
  ['subah', 'scene-morning'],
  ['dopahar', 'scene-day'],
  ['shaam', 'scene-evening'],
  ['raat', 'scene-night'],
] as const)('draws the %s scene behind the title', async (part, testID) => {
  await render(
    <SceneHeader part={part}>
      <Text>title</Text>
    </SceneHeader>,
  );
  expect(screen.getByTestId(testID, { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText('title')).toBeOnTheScreen();
});

it('writes a dash for an unknown nutrient, never a zero', async () => {
  await render(<MacroBar testID="macro" label="Protein" tone="green" eaten={null} target={96} />);
  expect(screen.getByText('— g / 96 g')).toBeOnTheScreen();
});
