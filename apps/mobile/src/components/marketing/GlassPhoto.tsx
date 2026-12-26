import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/ui';
import type { VenuePhoto } from '@/features/marketing/venuePhoto';

type Props = {
  photo: VenuePhoto | null;
  /** Height of the photo inside the bezel. */
  height: number;
  /** Corner radius of the photo; the bezel's follows it. */
  radius?: number;
  /** Width of the frosted bezel around the photo. */
  bezel?: number;
  /** Google's photographer credit, on a frosted pill (the big panel shows it). */
  showCredit?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * A venue's Google photo under a pane of glass: frosted bezel, light sheen, bright edge.
 * The station panel and the mini notification card use this same effect at different sizes.
 */
export function GlassPhoto({ photo, height, radius = 16, bezel = 5, showCredit = false, style }: Props) {
  return (
    <View style={[styles.bezel, { padding: bezel, borderRadius: radius + bezel }, style]}>
      <View style={[styles.frame, { height, borderRadius: radius }]}>
        {photo ? <Image source={{ uri: photo.url }} style={styles.photo} /> : null}
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(255,255,255,0.38)', 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0.06)']}
          locations={[0, 0.3, 0.55, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View pointerEvents="none" style={[styles.edge, { borderRadius: radius }]} />
        {showCredit && photo?.attribution ? (
          <BlurView intensity={30} tint="dark" style={styles.creditPill}>
            <Text style={styles.credit} numberOfLines={1}>
              Photo: {photo.attribution.name} · Google Maps
            </Text>
          </BlurView>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bezel: {
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    borderBottomColor: 'rgba(255,255,255,0.1)',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  frame: {
    overflow: 'hidden',
    backgroundColor: '#1C1C1C',
  },
  photo: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  edge: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  creditPill: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    maxWidth: '90%',
    borderRadius: 10,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  credit: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 11,
    fontWeight: '600',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 4,
  },
});
