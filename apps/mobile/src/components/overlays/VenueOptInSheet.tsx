import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Chip, Text, BottomSheet, Button, stationFont } from '@/components/ui';
import type { VenueOptInPrompt } from '@/features/venueOptIn/api';
import { colors, spacing } from '@/theme';

type VenueOptInFormProps = {
  prompt: VenueOptInPrompt;
  saving: boolean;
  error: string | null;
  /** The interests picked, in the pills' order. One or more is the yes; none is a "not now". */
  onDone: (interests: string[]) => void;
  /** Dark words and light chips, for the white page where the power bank comes out. */
  light?: boolean;
};

/**
 * The venue question: its name, "What interests you?", the chips, the consent
 * words, and Done. The words are the exact consent the server
 * stores: picking at least one chip and tapping Done is the yes. Renting never
 * depends on it. Shown on the screen where the power bank comes out, and as a
 * sheet on the map if it wasn't answered there.
 */
/** One gradient per interest chip on the white page, in the chips' order. */
const CHIP_GRADIENTS: Record<string, readonly [string, string]> = {
  happy_hour: ['#FF9A3C', '#FF5E62'],
  food_specials: ['#F7B733', '#FC4A1A'],
  drink_specials: ['#C471F5', '#7F53FC'],
  live_music: ['#22B0F6', '#1F68E0'],
  events: ['#F857A6', '#FF5858'],
  trivia: ['#2BD9A6', '#11998E'],
  game_days: ['#5B8DEF', '#8E54E9'],
  new_menu: ['#FDC830', '#F37335'],
};
/** Shown first and already picked, so people see at a glance that the chips can be tapped. */
const STARTER_INTEREST = 'events';

export function VenueOptInForm({ prompt, saving, error, onDone, light = false }: VenueOptInFormProps) {
  const muted = light ? colors.ink : colors.muted;
  const starter = prompt.interests.some((interest) => interest.id === STARTER_INTEREST) ? [STARTER_INTEREST] : [];
  const [picked, setPicked] = useState<string[]>(starter);
  useEffect(() => {
    setPicked(starter);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only for a new rental
  }, [prompt.rentalId]);
  const chips = [
    ...prompt.interests.filter((interest) => interest.id === STARTER_INTEREST),
    ...prompt.interests.filter((interest) => interest.id !== STARTER_INTEREST),
  ];

  const toggle = (id: string) =>
    setPicked((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]));
  const done = () => onDone(prompt.interests.map((interest) => interest.id).filter((id) => picked.includes(id)));

  return (
    <View style={styles.form}>
      <View style={styles.heading}>
        <Text variant="title" color={light ? colors.ink : colors.text} style={light && stationFont} accessibilityRole="header">
          {prompt.venueName}
        </Text>
        <Text color={muted}>What interests you?</Text>
      </View>

      <View style={styles.pills}>
        {chips.map((interest) => (
          <Chip
            key={interest.id}
            label={interest.label}
            selected={picked.includes(interest.id)}
            light={light}
            gradient={CHIP_GRADIENTS[interest.id]}
            onPress={() => {
              if (!saving) toggle(interest.id);
            }}
          />
        ))}
      </View>

      <Text variant="caption" color={muted} style={styles.consent}>
        {prompt.consentText}
      </Text>

      {error ? (
        <Text variant="caption" color={colors.danger}>
          {error}
        </Text>
      ) : null}

      <Button variant="station" label={saving ? 'Saving…' : 'Done'} disabled={saving} onPress={done} />
    </View>
  );
}

type VenueOptInSheetProps = Omit<VenueOptInFormProps, 'prompt'> & {
  prompt: VenueOptInPrompt | null;
  visible: boolean;
  /** Closed without answering: asked again next time the map opens during this rental. */
  onLater: () => void;
};

/** The same question as a sheet on the map, for a rental whose release screen didn't get an answer. */
export function VenueOptInSheet({ prompt, visible, saving, onLater, ...form }: VenueOptInSheetProps) {
  if (!prompt) return null;
  return (
    <BottomSheet visible={visible} onClose={saving ? () => undefined : onLater} style={styles.sheet}>
      <VenueOptInForm prompt={prompt} saving={saving} {...form} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: {
    paddingTop: spacing[6],
  },
  form: {
    gap: spacing[5],
  },
  heading: {
    gap: spacing[1],
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing[2],
  },
  consent: {
    lineHeight: 16,
  },
});
