import { useRef } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/ui';
import { GlassPhoto } from '@/components/marketing/GlassPhoto';
import { useVenuePhoto } from '@/features/marketing/venuePhoto';
import { distanceMiles, formatDistance } from '@/lib/distance';
import type { Coordinates, Station } from '@/types/station';
import { colors, spacing } from '@/theme';
import { nearestBarHeight } from './MapChrome';

const stationIcon = require('@cuub/assets/illustrations/Station.png');

const CARD_HEIGHT = 104;
const PHOTO_WIDTH = 124;
/** Lines up with the Scan to start button. */
const EDGE = spacing[5];
const GAP = spacing[3];
/** How much of the next card shows at the right of the screen, hinting at the swipe. */
const PEEK = 34;

/** Space the cards take above the bottom bar. */
export const NEARBY_CARDS_LIFT = CARD_HEIGHT + spacing[3];

type Props = {
  /** Closest first. */
  stations: Station[];
  userCoords: Coordinates;
  /** Which card is in front; the map's walking route leads to its station. */
  index: number;
  onIndexChange: (index: number) => void;
  /** The front card was tapped. */
  onOpen: (station: Station) => void;
};

/** The closest stations as a row of cards above Scan to start, swiped sideways one at a time. */
export function NearbyStationCards({ stations, userCoords, index, onIndexChange, onOpen }: Props) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const scrollRef = useRef<ScrollView>(null);
  const cardWidth = screenWidth - EDGE - GAP - PEEK;
  const step = cardWidth + GAP;
  // The row comes back after a station panel closes: start it on the card it was on.
  const startOffset = useRef({ x: index * step, y: 0 }).current;

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const at = Math.round(event.nativeEvent.contentOffset.x / step);
    const next = Math.max(0, Math.min(stations.length - 1, at));
    if (next !== index) onIndexChange(next);
  };

  return (
    <Animated.View
      entering={FadeInDown.duration(260)}
      exiting={FadeOutDown.duration(140)}
      pointerEvents="box-none"
      style={[styles.wrap, { bottom: nearestBarHeight(insets.bottom) + spacing[3] }]}
    >
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={step}
        disableIntervalMomentum
        contentOffset={startOffset}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={styles.row}
        contentContainerStyle={{
          paddingLeft: EDGE,
          // Lets the last card reach the same left edge as the others.
          paddingRight: screenWidth - EDGE - cardWidth,
          gap: GAP,
        }}
      >
        {stations.map((station, i) => (
          <NearbyStationCard
            key={station.id}
            station={station}
            miles={distanceMiles(userCoords, station)}
            width={cardWidth}
            onPress={() => {
              if (i === index) onOpen(station);
              else scrollRef.current?.scrollTo({ x: i * step, animated: true });
            }}
          />
        ))}
      </ScrollView>
    </Animated.View>
  );
}

function NearbyStationCard({
  station,
  miles,
  width,
  onPress,
}: {
  station: Station;
  miles: number;
  width: number;
  onPress: () => void;
}) {
  const { data: photo, isLoading } = useVenuePhoto(station.locationId);
  const count = station.hasLiveData ? String(Math.max(0, station.batteriesAvailable)) : '–';
  const distance = miles < 0.1 ? formatDistance(miles) : `${miles.toFixed(1)} mi`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${station.name}, ${distance} away, ${
        station.hasLiveData ? count : 'unknown'
      } powerbanks`}
      onPress={onPress}
      style={[styles.card, { width }]}
    >
      <View>
        <GlassPhoto
          photo={photo ?? null}
          height={CARD_HEIGHT - 22}
          radius={14}
          bezel={3}
          style={styles.photo}
        />
        {!photo && !isLoading ? (
          <View pointerEvents="none" style={styles.noPhoto}>
            <Image source={stationIcon} style={styles.noPhotoIcon} />
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <View>
          <Text style={styles.name} numberOfLines={2}>
            {station.name}
          </Text>
          <Text style={styles.distance} numberOfLines={1}>
            {distance} away
          </Text>
        </View>
        <View style={styles.countRow}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{count}</Text>
          </View>
          <Text style={styles.countLabel} numberOfLines={1}>
            {count === '1' ? 'Powerbank' : 'Powerbanks'}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: CARD_HEIGHT,
    zIndex: 20,
  },
  row: {
    // Keeps the cards' shadows from being cut off.
    overflow: 'visible',
  },
  card: {
    height: CARD_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[4],
    padding: 6,
    paddingRight: spacing[4],
    borderRadius: 23,
    backgroundColor: '#111111',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  photo: {
    width: PHOTO_WIDTH,
  },
  noPhoto: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noPhotoIcon: {
    width: 44,
    height: 54,
    resizeMode: 'contain',
  },
  body: {
    flex: 1,
    // Fits a two-line name.
    gap: 6,
  },
  name: {
    color: colors.white,
    fontSize: 15,
    lineHeight: 18,
    fontWeight: '700',
  },
  distance: {
    color: '#8E8E8A',
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '500',
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  badge: {
    minWidth: 26,
    height: 26,
    paddingHorizontal: 6,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    // The Directions button's light grey.
    backgroundColor: '#BBBBBB',
    borderWidth: 1,
    borderColor: '#DADADA',
  },
  badgeText: {
    color: colors.black,
    fontSize: 14,
    fontWeight: '700',
  },
  countLabel: {
    flexShrink: 1,
    color: colors.white,
    fontSize: 15,
    fontWeight: '500',
  },
});
