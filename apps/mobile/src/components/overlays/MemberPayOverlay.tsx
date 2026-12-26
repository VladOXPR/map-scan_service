import { ActivityIndicator, Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, stationFont, Button } from '@/components/ui';
import { formatMoney } from '@/features/billing/api';
import type { MemberCheckout } from '@/features/rentals/api';
import { colors, motion, spacing } from '@/theme';

/** The reader as drawn in taporinsert.svg. */
const reader = require('@cuub/assets/illustrations/TapOrInsertReader.png');
/** Apple's Apple Pay mark, from the design. */
const applePayMark = require('@cuub/assets/illustrations/ApplePayMark.png');

/** taporinsert.svg: light grey page, slate words, grey struck price. */
const PAGE = '#F2F2F2';
const STRUCK = '#999C9F';

type MemberPayOverlayProps = {
  checkout: MemberCheckout;
  paying: boolean;
  error: string | null;
  onPay: () => void;
};

/**
 * After a scan without the Pass: the station's reader and the member price
 * (+ tax) with the card-tap price struck out. Apple Pay opens by itself; if it
 * is closed, "Pay here" opens it again. The scanner's × closes the screen.
 * Built from the same Text and station Button as the Return screen.
 */
export function MemberPayOverlay({ checkout, paying, error, onPay }: MemberPayOverlayProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const money = (cents: number) => formatMoney(cents, checkout.currency, { showCents: true });
  // The design draws the reader three quarters of the page wide.
  const readerSize = Math.min(width * 0.75, 320);

  return (
    <Animated.View
      entering={FadeIn.duration(motion.base)}
      style={[
        StyleSheet.absoluteFill,
        styles.page,
        { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, spacing[4]) },
      ]}
    >
      <StatusBar style="dark" />
      <View style={styles.top}>
        <Image
          source={reader}
          style={{ width: readerSize, height: readerSize, marginLeft: readerSize * 0.1 }}
          accessibilityIgnoresInvertColors
        />
        <View
          style={styles.prices}
          accessible
          accessibilityLabel={`${money(checkout.memberCents)} plus tax, instead of ${money(checkout.regularCents)}`}
        >
          <View>
            <Text variant="title" color={STRUCK} style={stationFont}>
              {money(checkout.regularCents)}
            </Text>
            {/* A bar as heavy as the digits, as drawn in the design, not the thin text strike-through. */}
            <View style={styles.strike} />
          </View>
          <Text variant="title" color={colors.ink} style={stationFont}>
            {money(checkout.memberCents)} + tax
          </Text>
        </View>
        {error ? (
          <Text variant="caption" center color={colors.danger} style={styles.error} numberOfLines={2}>
            {error}
          </Text>
        ) : null}
      </View>

      <View style={styles.bottom}>
        <Button variant="station"
          label={paying ? '' : 'Pay here'}
          accessibilityLabel="Pay here with Apple Pay"
          onPress={onPay}
          disabled={paying}
          icon={paying ? <ActivityIndicator color={colors.white} /> : undefined}
          trailing={
            paying ? undefined : (
              <View style={styles.mark}>
                <Image source={applePayMark} style={styles.markImage} resizeMode="stretch" />
              </View>
            )
          }
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: {
    backgroundColor: PAGE,
  },
  top: {
    flex: 1,
    alignItems: 'center',
    paddingTop: spacing[4],
  },
  prices: {
    flexDirection: 'row',
    gap: spacing[2],
  },
  strike: {
    position: 'absolute',
    left: -2,
    right: -2,
    top: 13,
    height: 3,
    backgroundColor: STRUCK,
  },
  error: {
    marginTop: spacing[3],
    paddingHorizontal: spacing[5],
  },
  bottom: {
    paddingHorizontal: spacing[5],
  },
  mark: {
    width: 38,
    height: 24,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: colors.white,
  },
  markImage: {
    width: 38,
    height: 24,
  },
});
