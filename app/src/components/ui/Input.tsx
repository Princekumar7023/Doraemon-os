import { useState, type ComponentRef, type Ref } from 'react';
import { StyleSheet, TextInput, type TextInputProps } from 'react-native';

import { useTextStyle, type TextVariant } from '@/theme/fonts';
import { color, radius, size, space, stroke } from '@/theme/theme';

import { useEdge } from './surface';

type Props = Omit<TextInputProps, 'ref'> & {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  variant?: TextVariant;
};

/** A filled field with an outline that turns cream while it has the cursor. */
export function Input({ variant = 'body', style, onFocus, onBlur, multiline, ...props }: Props) {
  const edge = useEdge();
  const font = useTextStyle(variant);
  const [focused, setFocused] = useState(false);

  return (
    <TextInput
      placeholderTextColor={color.text2}
      selectionColor={color.yellow}
      cursorColor={color.yellow}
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
      // A fixed line height clips typed text in a single-line Android field.
      style={[font, !multiline && styles.single, styles.field, { borderColor: focused ? color.text : edge }, style]}
    />
  );
}

const styles = StyleSheet.create({
  single: { lineHeight: undefined },
  field: {
    minHeight: size.touch,
    borderRadius: radius.input,
    borderWidth: stroke.control,
    backgroundColor: color.higher,
    color: color.text,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
});
