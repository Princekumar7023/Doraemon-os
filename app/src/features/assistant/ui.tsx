/**
 * The pilot look's building blocks (docs/design/ui-style-guide.md, "New direction (pilot)").
 * Assistant screen only; built from the `v2` tokens so they can move to components/ui later.
 */
import { useState, type ComponentRef, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps, type TextProps, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { WarningCircleIcon, WifiSlashIcon, type Icon } from '@/components/ui/icons';
import { Press, tick } from '@/components/ui/Press';
import { useTextStyle, type TextVariant } from '@/theme/fonts';
import { size, space, v2 } from '@/theme/theme';

import { Glow } from './Glow';

export type Tone = 'text' | 'text2' | 'gold' | 'onGold' | 'blue' | 'pink' | 'green' | 'yellow';

type TextPropsV2 = TextProps & { variant?: TextVariant; tone?: Tone };

/** Text in the pilot colours; size and face still come from the shared type scale. */
export function PText({ tone = 'text', style, ...props }: TextPropsV2) {
  return <AppText {...props} style={[{ color: v2.color[tone] }, style]} />;
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  icon?: Icon;
  testID?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** The one gold button. It glows only when it is the main thing to press on the screen. */
export function GoldButton({ label, onPress, disabled, busy, icon: IconShape, glow, testID, accessibilityLabel, style }: ButtonProps & { glow?: boolean }) {
  const off = Boolean(disabled || busy);
  return (
    <Press
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: off, busy: Boolean(busy) }}
      disabled={off}
      onPress={() => {
        tick();
        onPress();
      }}
      containerStyle={style}
      style={styles.seat}>
      {glow && !off && <Glow />}
      {/* Two separate faces: Android can drop the corners of a view that changes its fill. */}
      {off ? (
        <View style={[styles.button, styles.off]}>
          {IconShape && <IconShape size={size.iconSmall} color={v2.color.text2} weight="bold" />}
          <PText variant="button" tone="text2" style={styles.center}>
            {label}
          </PText>
        </View>
      ) : (
        <View style={[styles.button, styles.gold]}>
          {IconShape && <IconShape size={size.iconSmall} color={v2.color.onGold} weight="bold" />}
          <PText variant="button" tone="onGold" style={styles.center}>
            {label}
          </PText>
        </View>
      )}
    </Press>
  );
}

/** Every other button: an outline that reads on any pilot surface. */
export function QuietButton({ label, onPress, disabled, icon: IconShape, testID, accessibilityLabel, style }: ButtonProps) {
  return (
    <Press
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      containerStyle={style}
      style={[styles.button, styles.quiet, disabled && styles.quietOff]}>
      {IconShape && <IconShape size={size.iconSmall} color={disabled ? v2.color.text2 : v2.color.text} />}
      <PText variant="label" tone={disabled ? 'text2' : 'text'} style={styles.center}>
        {label}
      </PText>
    </Press>
  );
}

type IconActionProps = { icon: Icon; label: string; onPress: () => void; disabled?: boolean; testID?: string };

/** An icon alone, on a 48 dp target. The label is what a screen reader says. */
export function IconAction({ icon: IconShape, label, onPress, disabled, testID }: IconActionProps) {
  return (
    <Press
      testID={testID}
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      containerStyle={styles.iconTarget}
      style={[styles.iconTarget, styles.iconFace]}>
      <IconShape size={size.icon} color={disabled ? v2.color.edge : v2.color.text} />
    </Press>
  );
}

type ChoiceProps = { label: string; selected: boolean; onPress: () => void; disabled?: boolean; testID?: string };

/** One choice among a few. Chosen is solid cream with dark text, so it reads without colour. */
export function Choice({ label, selected, onPress, disabled, testID }: ChoiceProps) {
  return (
    <Press
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={selected ? [styles.choice, styles.chosen] : styles.choice}>
      <PText variant="label" tone={selected ? 'onGold' : 'text'}>
        {label}
      </PText>
    </Press>
  );
}

type FieldProps = Omit<TextInputProps, 'ref'> & { ref?: Ref<ComponentRef<typeof TextInput>> };

/** A text box on a pilot surface. The outline turns gold while it has the cursor. */
export function Field({ style, onFocus, onBlur, multiline, ...props }: FieldProps) {
  const font = useTextStyle('body');
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      placeholderTextColor={v2.color.text2}
      selectionColor={v2.color.gold}
      cursorColor={v2.color.gold}
      keyboardAppearance="dark"
      multiline={multiline}
      textAlignVertical={multiline ? 'top' : 'center'}
      {...props}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      style={[font, !multiline && styles.single, styles.field, { borderColor: focused ? v2.color.gold : v2.color.edge }, style]}
    />
  );
}

export type NoticeTone = 'error' | 'offline';

/** Something went wrong. The icon and the words say what; colour is never the only signal. */
export function Notice({ children, tone = 'error', testID }: { children: string; tone?: NoticeTone; testID?: string }) {
  const IconShape = tone === 'offline' ? WifiSlashIcon : WarningCircleIcon;
  return (
    <View style={styles.notice}>
      <IconShape size={size.icon} color={v2.color.gold} weight={tone === 'error' ? 'fill' : 'regular'} />
      <PText testID={testID} variant="label" accessibilityRole="alert" style={styles.flex}>
        {children}
      </PText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center', flexShrink: 1 },
  seat: { justifyContent: 'center' },
  button: {
    minHeight: size.touch,
    borderRadius: v2.radius.button,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  gold: { backgroundColor: v2.color.gold },
  off: { backgroundColor: v2.color.raised, borderWidth: 1, borderColor: v2.color.border },
  quiet: { borderWidth: 1, borderColor: v2.color.edge },
  quietOff: { borderColor: v2.color.border },
  iconTarget: { width: size.touch, height: size.touch },
  iconFace: { borderRadius: v2.radius.pill, alignItems: 'center', justifyContent: 'center' },
  choice: {
    minHeight: size.touch,
    minWidth: size.touch,
    borderRadius: v2.radius.pill,
    borderWidth: 1,
    borderColor: v2.color.edge,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  chosen: { backgroundColor: v2.color.text, borderColor: v2.color.text },
  single: { lineHeight: undefined },
  field: {
    minHeight: size.touch,
    borderRadius: space.lg,
    borderWidth: 1,
    backgroundColor: v2.color.raised,
    color: v2.color.text,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: v2.radius.button,
    borderWidth: 1,
    borderColor: v2.color.border,
    backgroundColor: v2.color.raised,
  },
});
