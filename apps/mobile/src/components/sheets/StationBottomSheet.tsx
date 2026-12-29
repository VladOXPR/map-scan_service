import { forwardRef, useMemo } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import BottomSheet, {
  BottomSheetView,
  useBottomSheetTimingConfigs,
} from '@gorhom/bottom-sheet';
import { Easing } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Text } from '@/components/ui';
import { RentalClockButton, ScanButton, type TileFrame } from '@/components/overlays/MapChrome';
import { formatDistance, distanceMiles } from '@/lib/distance';
import { useVenuePhoto } from '@/features/marketing/venuePhoto';
import { GlassPhoto } from '@/components/marketing/GlassPhoto';
import { PromoCardFace } from '@/components/marketing/PromoMiniCard';
import {
  PROMO_MESSAGE_MAX_LINES,
  PROMO_MESSAGE_TEXT,
  STATION_PANEL_HANDLE,
  promoPanelHeight,
  stationPanelBottomPad,
  stationPanelHeight,
} from './panelSize';
import type { Coordinates, Station } from '@/types/station';
import { colors, radius, spacing } from '@/theme';

const stationIcon = require('@cuub/assets/illustrations/Station.png');
const stationHeroStand = require('@cuub/assets/illustrations/Station_on_stand.png');
const stationHeroTall = require('@cuub/assets/illustrations/Tall.png');

type StationBottomSheetProps = {
  station: Station | null;
  userCoords: Coordinates | null;
  onClose: () => void;
  onDirections: (station: Station) => void;
  onScan: (tile: TileFrame | null) => void;
  /** Set while a power bank is out: the rental time replaces Scan. */
  rentalStartedAt?: string | null;
  onRentalPress?: () => void;
  onChangeIndex?: (index: number) => void;
  onAnimate?: (fromIndex: number, toIndex: number) => void;
  /**
   * A host's notification the person tapped: the message takes the place of the station's numbers
   * and illustration, and Directions is the one button (the host's own action comes later).
   */
  promo?: { message: string; sentAt: number } | null;
  /** How many lines the promo's message takes (measured before the panel opens), for its height. */
  promoLines?: number;
};

/** The sheet's drag handle row above the content. */

function sentLabel(sentAt: number): string {
  const when = new Date(sentAt);
  const time = when.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const today = new Date().toDateString() === when.toDateString();
  return today ? `Today, ${time}` : `${when.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${time}`;
}

export const StationBottomSheet = forwardRef<BottomSheet, StationBottomSheetProps>(
  function StationBottomSheet(
    {
      station,
      userCoords,
      onClose,
      onDirections,
      onScan,
      rentalStartedAt,
      onRentalPress,
      onChangeIndex,
      onAnimate,
      promo,
      promoLines,
    },
    ref,
  ) {
    const insets = useSafeAreaInsets();
    // One height for every station panel, sized to fit its contents (see panelSize.ts).
    // The content fills that height so the buttons sit at the bottom, photo or not.
    const { height: windowHeight } = useWindowDimensions();
    // A host's panel is shorter: its message in place of the station; sized before it opens.
    const sheetHeight = promo
      ? promoPanelHeight(windowHeight, insets.bottom, promoLines ?? 2, Number.isFinite(station?.latitude))
      : stationPanelHeight(windowHeight, insets.bottom);
    const snapPoints = useMemo(() => [sheetHeight], [sheetHeight]);
    const panelHeight = sheetHeight - STATION_PANEL_HANDLE;
    const bottomPad = stationPanelBottomPad(insets.bottom);
    // The venue's Google Maps photo, above the station; a venue not on the map (NaN pin) has none.
    const venuePhoto = useVenuePhoto(
      station && Number.isFinite(station.latitude) ? station.locationId : null,
    );
    const photo = venuePhoto.data ?? null;
    const animationConfigs = useBottomSheetTimingConfigs({
      duration: 220,
      easing: Easing.out(Easing.cubic),
    });

    const distanceLabel = useMemo(() => {
      if (!station || !userCoords) return '—';
      const miles = distanceMiles(userCoords, {
        latitude: station.latitude,
        longitude: station.longitude,
      });
      if (miles < 0.1) return formatDistance(miles);
      return `${miles.toFixed(1)} mi`;
    }, [station, userCoords]);

    const hasLive = Boolean(station?.hasLiveData);

    const slotCount = useMemo(() => {
      if (!station) return 6;
      const filled = Math.max(0, station.batteriesAvailable);
      const open =
        station.openSlots != null ? Math.max(0, station.openSlots) : null;
      if (hasLive && open != null) {
        const sum = filled + open;
        if (sum > 0) return sum;
      }
      if (station.slotCapacity) return station.slotCapacity;
      return 6;
    }, [station, hasLive]);

    const powerbanks = hasLive ? (station?.batteriesAvailable ?? 0) : null;
    const slotsToReturn = hasLive
      ? (station?.openSlots ?? Math.max(0, slotCount - (powerbanks ?? 0)))
      : null;
    const heroImage = slotCount >= 24 ? stationHeroTall : stationHeroStand;

    const isUnavailable =
      station != null &&
      (station.online === false || station.locationInactive === true);

    return (
      <BottomSheet
        ref={ref}
        index={-1}
        enablePanDownToClose
        enableDynamicSizing={false}
        snapPoints={snapPoints}
        animationConfigs={animationConfigs}
        animateOnMount={false}
        onClose={onClose}
        onChange={onChangeIndex}
        onAnimate={onAnimate}
        // No backdrop — map stays undimmed and interactive above the sheet.
        backgroundStyle={styles.sheet}
        handleIndicatorStyle={styles.handle}
        style={styles.sheetContainer}
      >
        <BottomSheetView
          style={[
            styles.content,
            { paddingBottom: bottomPad },
          ]}
        >
          {station ? (
            // BottomSheetView sizes to its content, so the body carries the panel's height itself.
            <View style={[styles.body, { height: panelHeight - bottomPad }]}>
              <View style={styles.headerBlock}>
                <View style={styles.headerRow}>
                  <Text style={styles.walkTitle} numberOfLines={1}>
                    {station.name}
                  </Text>
                  {!isUnavailable ? (
                    <View style={styles.distancePill}>
                      <Image source={stationIcon} style={styles.pillIcon} />
                      <Text style={styles.distanceText}>{distanceLabel}</Text>
                    </View>
                  ) : null}
                </View>
                <View style={styles.headerDivider} />
              </View>

              {/* A venue with a promo going shows the mini promo card where its photo would be;
                  the panel's own Directions stays at the bottom. */}
              {!promo && station.promo ? (
                <PromoCardFace photo={photo} message={station.promo.message} />
              ) : photo || venuePhoto.isLoading ? (
                <GlassPhoto photo={photo} height={190} showCredit />
              ) : null}

              {promo ? (
                <View style={styles.promoSection}>
                  <Text style={styles.promoWhen}>{sentLabel(promo.sentAt)}</Text>
                  <Text style={styles.promoMessage} numberOfLines={PROMO_MESSAGE_MAX_LINES}>{promo.message}</Text>
                </View>
              ) : (
                <View style={styles.infoSection}>
                  <View style={styles.infoCopy}>
                    <Text style={styles.stationType}>{slotCount} slot station</Text>

                    {hasLive ? (
                      <View style={styles.statRows}>
                        <View style={styles.statRow}>
                          <View style={[styles.statBadge, styles.statBadgeLight]}>
                            <Text style={[styles.statBadgeText, styles.statBadgeTextDark]}>{powerbanks}</Text>
                          </View>
                          <Text style={styles.statLabel}>Powerbanks</Text>
                        </View>

                        <View style={styles.statRow}>
                          <View style={[styles.statBadge, styles.statBadgeGrey]}>
                            <Text style={styles.statBadgeText}>
                              {slotsToReturn}
                            </Text>
                          </View>
                          <Text style={styles.statLabel}>Slots to return</Text>
                        </View>
                      </View>
                    ) : null}
                  </View>

                  <Image
                    source={heroImage}
                    style={slotCount >= 24 ? styles.heroImageTall : styles.heroImage}
                  />
                </View>
              )}

              {promo ? (
                // For now Directions is the action; pinned to the bottom like every panel's buttons.
                <Button
                  label="Directions"
                  variant="neutral"
                  onPress={() => onDirections(station)}
                  style={[styles.directions, styles.pinned]}
                  labelStyle={styles.directionsLabel}
                />
              ) : isUnavailable ? (
                <Button variant="blue" label="Location Inactive" disabled onPress={() => {}} style={styles.pinned} />
              ) : (
                <View style={styles.actions}>
                  <View style={styles.action}>
                    <Button
                      label="Directions"
                      variant="neutral"
                      onPress={() => onDirections(station)}
                      style={styles.directions}
                      labelStyle={styles.directionsLabel}
                    />
                  </View>
                  <View style={styles.action}>
                    {rentalStartedAt && onRentalPress ? (
                      <RentalClockButton startedAt={rentalStartedAt} onPress={onRentalPress} />
                    ) : (
                      <ScanButton label="Scan" onPress={onScan} />
                    )}
                  </View>
                </View>
              )}
            </View>
          ) : (
            <View style={styles.empty}>
              <Text muted center>
                Select a station on the map
              </Text>
            </View>
          )}
        </BottomSheetView>
      </BottomSheet>
    );
  },
);

const styles = StyleSheet.create({
  sheetContainer: {
    // Keep the sheet chrome on top without blocking map touches above it.
    zIndex: 30,
    elevation: 30,
  },
  sheet: {
    backgroundColor: '#111111',
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  handle: {
    backgroundColor: 'rgba(255,255,255,0.28)',
    width: 44,
  },
  content: {
    paddingHorizontal: spacing[5],
    flex: 1,
  },
  body: {
    gap: spacing[5],
    paddingTop: spacing[2],
  },
  headerBlock: {
    gap: spacing[4],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'nowrap',
    gap: spacing[3],
  },
  walkTitle: {
    color: colors.white,
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '700',
    flexShrink: 1,
  },
  distancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    backgroundColor: '#BBBBBB',
    borderWidth: 1,
    borderColor: '#DADADA',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 6,
  },
  pillIcon: {
    width: 18,
    height: 22,
    resizeMode: 'contain',
  },
  distanceText: {
    color: '#000000',
    fontSize: 15,
    lineHeight: 18,
    fontWeight: '600',
  },
  headerDivider: {
    height: 2,
    backgroundColor: '#292929',
    marginHorizontal: -spacing[5],
  },
  infoSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    minHeight: 160,
  },
  infoCopy: {
    flex: 1,
    gap: spacing[4],
    paddingRight: spacing[2],
  },
  stationType: {
    color: colors.white,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
  },
  statRows: {
    gap: spacing[3],
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
  },
  statBadge: {
    width: 28,
    height: 28,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** The Directions button's light grey, as on the nearby cards. */
  statBadgeLight: {
    backgroundColor: '#BBBBBB',
    borderWidth: 1,
    borderColor: '#DADADA',
  },
  statBadgeGrey: {
    backgroundColor: '#4C4C4C',
  },
  statBadgeText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
  statBadgeTextDark: {
    color: colors.black,
  },
  statLabel: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '500',
  },
  fill: {
    flex: 1,
  },
  promoSection: {
    gap: spacing[2],
  },
  promoWhen: {
    color: '#8E8E8A',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
  },
  promoMessage: {
    color: colors.white,
    ...PROMO_MESSAGE_TEXT,
  },
  heroImage: {
    width: 110,
    height: 180,
    resizeMode: 'contain',
  },
  heroImageTall: {
    width: 96,
    height: 200,
    resizeMode: 'contain',
  },
  empty: {
    paddingVertical: spacing[6],
  },
  actions: {
    flexDirection: 'row',
    gap: spacing[3],
    marginTop: 'auto',
  },
  pinned: {
    marginTop: 'auto',
  },
  /** Equal halves whatever the labels: each button fills its own half. */
  action: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
  },
  directions: {
    // Same outer size and corners as the gradient Scan button (56 + its 2pt border).
    minHeight: 60,
    borderRadius: radius.button + 4,
  },
  directionsLabel: {
    fontWeight: '800',
  },
});
