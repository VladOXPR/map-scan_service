import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import type { VenueSubscription } from '@/features/venueOptIn/api';
import { colors, radius, spacing } from '@/theme';

type VenueTextsSectionProps = {
  venues: VenueSubscription[];
  /** The venue being turned off, while it saves. */
  stopping: string | null;
  onStop: (locationId: string) => void;
};

/** Account screen: the venues this number gets perk texts from, each with its own off switch. */
export function VenueTextsSection({ venues, stopping, onStop }: VenueTextsSectionProps) {
  if (venues.length === 0) return null;
  return (
    <View style={styles.root}>
      <Text muted style={styles.label}>
        Venue texts
      </Text>
      {venues.map((venue) => (
        <View key={venue.locationId} style={styles.row}>
          <Text style={styles.name} numberOfLines={1}>
            {venue.venueName}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Stop texts from ${venue.venueName}`}
            disabled={stopping !== null}
            onPress={() => onStop(venue.locationId)}
            style={styles.stop}
            hitSlop={8}
          >
            <Text variant="caption" style={styles.stopLabel}>
              {stopping === venue.locationId ? 'Stopping…' : 'Stop texts'}
            </Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing[2],
  },
  label: {
    marginBottom: spacing[1],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[3],
    paddingVertical: spacing[2],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  name: {
    flex: 1,
    fontWeight: '600',
  },
  stop: {
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  stopLabel: {
    color: colors.white,
    fontWeight: '600',
  },
});
