/**
 * One story: its picture (or its category's tile), category, headline, source, time and bookmark.
 * A tap opens it at the source. The picture never holds anything up: it loads when it can.
 */
import { useState } from 'react';
import { Image, Linking, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { IconButton } from '@/components/ui/IconButton';
import {
  BookmarkSimpleIcon,
  BriefcaseIcon,
  CpuIcon,
  GlobeIcon,
  HouseLineIcon,
  NewspaperIcon,
  type Icon,
} from '@/components/ui/icons';
import { Press, tick } from '@/components/ui/Press';
import { color, radius, semantic, size, space, stroke, tint, type Tone } from '@/theme/theme';

import { toggleBookmark, useBookmarks } from './bookmarks';
import type { Category, Story } from './validators';

export const CATEGORY_LOOK: Record<Category, { label: string; icon: Icon; tone: Tone }> = {
  india: { label: 'India', icon: HouseLineIcon, tone: 'calories' },
  tech: { label: 'Tech', icon: CpuIcon, tone: 'tasks' },
  business: { label: 'Business', icon: BriefcaseIcon, tone: 'money' },
  world: { label: 'World', icon: GlobeIcon, tone: 'focus' },
};
const PLAIN = { label: 'Khabar', icon: NewspaperIcon, tone: 'news' as Tone };

const MINUTE = 60_000;

/** "2 ghante pehle"; empty for no time or one that is not yet. */
export function ago(published: string | undefined, now: number): string {
  if (!published) return '';
  const minutes = Math.floor((now - Date.parse(published)) / MINUTE);
  if (!(minutes >= 0)) return '';
  if (minutes < 1) return 'abhi';
  if (minutes < 60) return `${minutes} min pehle`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? '1 ghanta pehle' : `${hours} ghante pehle`;
  return `${Math.floor(hours / 24)} din pehle`;
}

export function StoryCard({ story }: { story: Story }) {
  const [broken, setBroken] = useState(false);
  const [noPicture, setNoPicture] = useState(false);
  // Read once: a time that ticks while it is read would only distract.
  const [now] = useState(() => Date.now());
  const saved = useBookmarks().some((one) => one.link === story.link);
  const { label, icon: IconShape, tone } = story.category ? CATEGORY_LOOK[story.category] : PLAIN;
  const when = ago(story.published, now);

  return (
    <View style={styles.card}>
      <Press
        testID="news-item"
        accessibilityRole="link"
        accessibilityLabel={`${story.headline}. ${story.source}. Kholne ke liye tap karo.`}
        onPress={() => Linking.openURL(story.link).catch(() => setBroken(true))}
        style={styles.story}>
        <View style={[styles.thumb, { backgroundColor: tint[tone].fill, borderColor: tint[tone].border }]}>
          <IconShape size={size.icon} color={semantic[tone]} />
          {story.image && !noPicture && (
            <Image
              testID="news-image"
              source={{ uri: story.image }}
              // Decoded at the size it is shown, which keeps a large picture off the memory.
              resizeMethod="resize"
              onError={() => setNoPicture(true)}
              style={StyleSheet.absoluteFill}
              accessible={false}
            />
          )}
        </View>
        <View style={styles.words}>
          <View style={styles.meta}>
            <IconShape size={size.iconSmall} color={semantic[tone]} />
            <AppText variant="caption" tone="text2">
              {label}
            </AppText>
          </View>
          <AppText numberOfLines={3}>{story.headline}</AppText>
        </View>
      </Press>
      <View style={styles.foot}>
        <View style={styles.pill}>
          <AppText variant="caption">{story.source}</AppText>
        </View>
        <AppText variant="caption" tone={broken ? 'gold' : 'text2'} style={styles.when}>
          {broken ? 'Khul nahi paaya.' : when}
        </AppText>
        <IconButton
          testID="news-bookmark"
          icon={BookmarkSimpleIcon}
          filled={saved}
          label={saved ? 'Bookmark hatao' : 'Bookmark karo'}
          onPress={() => {
            tick();
            toggleBookmark(story);
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderTopWidth: stroke.divider, borderTopColor: color.border, paddingTop: space.sm },
  story: { flexDirection: 'row', gap: space.md, minHeight: size.touch },
  thumb: {
    width: size.thumb,
    height: size.thumb,
    borderRadius: radius.input,
    borderWidth: stroke.divider,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1, gap: space.xs },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pill: {
    flexShrink: 1,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    borderWidth: stroke.divider,
    borderColor: color.border,
    backgroundColor: color.raised,
  },
  when: { flex: 1 },
});
