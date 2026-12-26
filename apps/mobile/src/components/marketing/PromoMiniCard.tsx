import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/ui";
import { GlassPhoto } from "@/components/marketing/GlassPhoto";
import { useVenuePhoto } from "@/features/marketing/venuePhoto";
import type { VenuePromo } from "@/features/marketing/promoStore";
import type { VenuePhoto } from "@/features/marketing/venuePhoto";
import { spacing } from "@/theme";

/** Below the profile and Support buttons at the top of the map. */
const CHROME_HEIGHT = 44;

type Props = {
  promo: VenuePromo;
  /** False for a venue that isn't on the map: no photo lookup. */
  onMap: boolean;
  /** Tapping the card opens the venue's full panel again. */
  onOpen: () => void;
  onDirections: () => void;
};

/**
 * The mini promo card itself: the venue's photo under the same glass as the panel, the message,
 * and Directions when there is a place for it. The map's mini card and the station panel both draw it.
 */
export function PromoCardFace({
  photo,
  message,
  onPress,
  onDirections,
  accessibilityLabel,
}: {
  photo: VenuePhoto | null;
  message: string;
  onPress?: () => void;
  onDirections?: () => void;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel ?? message}
      style={styles.card}
    >
      <GlassPhoto photo={photo} height={84} radius={12} bezel={3} style={styles.photo} />
      <View style={styles.body}>
        <Text style={styles.message} numberOfLines={2}>
          {message}
        </Text>
        {onDirections ? (
          <Pressable onPress={onDirections} hitSlop={6} style={styles.directions}>
            <Text style={styles.directionsLabel}>Directions</Text>
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

/**
 * A host's notification, kept at the top of the map after its panel is closed: the venue's photo
 * under the same glass as the panel, the message, and Directions. It stays until the promotion ends.
 */
export function PromoMiniCard({ promo, onMap, onOpen, onDirections }: Props) {
  const insets = useSafeAreaInsets();
  const photo = useVenuePhoto(onMap ? promo.locationId : null).data ?? null;

  return (
    <Animated.View
      entering={FadeInUp.duration(220)}
      exiting={FadeOutUp.duration(180)}
      style={[
        styles.wrap,
        { top: insets.top + spacing[2] + CHROME_HEIGHT + spacing[3] },
      ]}
    >
      <PromoCardFace
        photo={photo}
        message={promo.message}
        onPress={onOpen}
        onDirections={onDirections}
        accessibilityLabel={`${promo.venueName}: ${promo.message}`}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: spacing[5],
    right: spacing[5],
    zIndex: 25,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[4],
    padding: 6,
    paddingRight: spacing[4],
    borderRadius: 22,
    backgroundColor: "#111111",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.14)",
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  photo: {
    width: 136,
  },
  body: {
    flex: 1,
    gap: spacing[3],
    alignItems: "flex-start",
  },
  message: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
    lineHeight: 19,
  },
  directions: {
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    paddingHorizontal: spacing[4],
    paddingVertical: 7,
  },
  directionsLabel: {
    color: "#000000",
    fontSize: 15,
    fontWeight: "600",
  },
});
