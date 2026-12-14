/** The parts of the entry form beyond amount, category and note: account, tags and split. */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Input } from '@/components/ui/Input';
import type { Account } from '@/features/accounts/logic';
import { CATEGORIES } from '@/lib/categories';
import { formatINR } from '@/lib/dates';
import { color, space, stroke } from '@/theme/theme';

import { categoryIcon } from './categoryIcons';
import { MAX_PARTS, MIN_PARTS, remaining, startParts, type PartDraft } from './split';
import { addTags, MAX_TAGS, suggestTags, TAG_MAX } from './tags';
import { parseAmount, type Kind } from './validators';

type AccountProps = {
  index: number;
  accounts: Account[];
  selected: string | undefined;
  onSelect: (id: string) => void;
};

/** Nothing to choose with one account only. */
export function AccountPicker({ index, accounts, selected, onSelect }: AccountProps) {
  if (accounts.length < 2) return null;
  return (
    <View style={styles.group} accessibilityRole="radiogroup">
      <AppText variant="caption" tone="text2">
        Account
      </AppText>
      <View style={styles.line}>
        {accounts.map((account) => (
          <Chip
            key={account.id}
            testID={`entry-account-${account.name}-${index}`}
            accessibilityRole="radio"
            label={account.name}
            selected={account.id === selected}
            onPress={() => onSelect(account.id)}
          />
        ))}
      </View>
    </View>
  );
}

type TagsProps = {
  index: number;
  tags: string[];
  typed: string;
  past: string[];
  onChange: (tags: string[], typed: string) => void;
};

export function TagsField({ index, tags, typed, past, onChange }: TagsProps) {
  const full = tags.length >= MAX_TAGS;
  const add = (words: string) => onChange(addTags(tags, words), '');
  return (
    <View style={styles.group}>
      {tags.length > 0 && (
        <View style={styles.line}>
          {tags.map((tag) => (
            <Button
              key={tag}
              testID={`entry-tag-${tag}-${index}`}
              variant="ghost"
              label={`#${tag} ×`}
              accessibilityLabel={`Tag ${tag} hatao`}
              onPress={() => onChange(tags.filter((other) => other !== tag), typed)}
            />
          ))}
        </View>
      )}
      {full ? (
        <AppText variant="caption" tone="text2">
          {`${MAX_TAGS} tag ho gaye.`}
        </AppText>
      ) : (
        <>
          <Input
            testID={`entry-tags-${index}`}
            accessibilityLabel="Tag"
            value={typed}
            // A space or a comma finishes the tag, as the keyboard's done key does.
            onChangeText={(text) => (/[\s,]$/.test(text) ? add(text) : onChange(tags, text))}
            onSubmitEditing={() => add(typed)}
            submitBehavior="submit"
            autoCapitalize="none"
            maxLength={TAG_MAX + 1}
            placeholder="Tag (optional), jaise trip"
          />
          <View style={styles.line}>
            {suggestTags(past, tags, typed).map((tag) => (
              <Button
                key={tag}
                testID={`entry-suggest-${tag}-${index}`}
                variant="ghost"
                label={`#${tag}`}
                accessibilityLabel={`Tag ${tag} lagao`}
                onPress={() => add(tag)}
              />
            ))}
          </View>
        </>
      )}
    </View>
  );
}

type SplitProps = {
  index: number;
  kind: Kind;
  /** The entry's own category and typed amount. */
  category: string;
  amount: string;
  parts: PartDraft[] | null;
  onChange: (parts: PartDraft[] | null) => void;
};

export function SplitFields({ index, kind, category, amount, parts, onChange }: SplitProps) {
  // Which part's category list is open.
  const [open, setOpen] = useState<number | null>(null);
  if (!parts) {
    return (
      <View style={styles.line}>
        <Button
          testID={`entry-split-${index}`}
          variant="ghost"
          label="Split karo"
          onPress={() => onChange(startParts(category))}
        />
      </View>
    );
  }

  const change = (at: number, patch: Partial<PartDraft>) =>
    onChange(parts.map((part, i) => (i === at ? { ...part, ...patch } : part)));
  // Typed figures are being checked here, so these are not masked.
  const left = remaining(parseAmount(amount) ?? 0, parts);
  const state =
    parseAmount(amount) === null
      ? 'Upar total amount likho'
      : left === 0
        ? 'Poora bat gaya'
        : left > 0
          ? `Baaki: ${formatINR(left)}`
          : `${formatINR(-left)} zyada`;

  return (
    <View style={styles.group}>
      {parts.map((part, at) => {
        const IconShape = categoryIcon(part.category);
        return (
          <View key={at} style={styles.part}>
            <View style={styles.line}>
              <Button
                testID={`split-category-${index}-${at}`}
                variant="ghost"
                icon={IconShape}
                label={part.category}
                accessibilityLabel={`Hissa ${at + 1} ki category: ${part.category}`}
                onPress={() => setOpen(open === at ? null : at)}
              />
              <Input
                testID={`split-amount-${index}-${at}`}
                accessibilityLabel={`Hissa ${at + 1} ka amount`}
                value={part.amount}
                onChangeText={(text) => change(at, { amount: text })}
                keyboardType="decimal-pad"
                maxLength={14}
                placeholder="₹"
                style={styles.fill}
              />
              {parts.length > MIN_PARTS && (
                <Button
                  testID={`split-remove-${index}-${at}`}
                  variant="ghost"
                  label="Hatao"
                  accessibilityLabel={`Hissa ${at + 1} hatao`}
                  onPress={() => {
                    setOpen(null);
                    onChange(parts.filter((_, i) => i !== at));
                  }}
                />
              )}
            </View>
            {open === at && (
              <View style={styles.line}>
                {CATEGORIES[kind].map((name) => (
                  <Chip
                    key={name}
                    testID={`split-option-${name}-${index}-${at}`}
                    label={name}
                    selected={part.category === name}
                    onPress={() => {
                      change(at, { category: name });
                      setOpen(null);
                    }}
                  />
                ))}
              </View>
            )}
          </View>
        );
      })}
      <AppText testID={`split-remaining-${index}`} variant="strong" accessibilityLiveRegion="polite">
        {state}
      </AppText>
      <View style={styles.line}>
        {parts.length < MAX_PARTS && (
          <Button
            testID={`split-add-${index}`}
            variant="ghost"
            label="Aur ek hissa"
            onPress={() => onChange([...parts, { category: 'Other', amount: '' }])}
          />
        )}
        <Button
          testID={`split-off-${index}`}
          variant="ghost"
          label="Split hatao"
          onPress={() => {
            setOpen(null);
            onChange(null);
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flexGrow: 1, flexBasis: 96 },
  group: { gap: space.sm },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  part: {
    gap: space.sm,
    paddingBottom: space.sm,
    borderBottomWidth: stroke.divider,
    borderBottomColor: color.border,
  },
});
