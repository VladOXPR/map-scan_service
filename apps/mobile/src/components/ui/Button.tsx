import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Text } from './Text';
import { colors, gradients, motion, radius, spacing } from '@/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** The app's blue gradient button (Scan to start, Done, Try again): left-to-right, light blue rim. */
export const BLUE_GRADIENT = gradients.cta;
export const BLUE_BORDER = '#49B6FF';
/** The station's dark "Start" / "Tap to pay" pill: top-to-bottom gradient, dark rim (POSapp StartRentButton). */
export const STATION_GRADIENT = ['#413E43', '#1E1C1F'] as const;
export const STATION_BORDER = '#38373A';

/**
 * Flat: `primary` blue, `secondary` grey, `inverse` white, `ghost` outlined, `neutral` light grey.
 * Gradient: `blue` (the app's main action), `station` (the station's dark pill),
 * `outline` (black with a white rim, the station's second choice).
 */
type Variant = 'primary' | 'secondary' | 'inverse' | 'ghost' | 'neutral' | 'blue' | 'station' | 'outline';

export type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  variant?: Variant;
  loading?: boolean;
  /** Stretch across the parent. Default: on for flat buttons, the parent decides for the others. */
  fullWidth?: boolean;
  /** Before the label. */
  icon?: ReactNode;
  /** After the label, e.g. the Apple Pay mark on "Pay here". */
  trailing?: ReactNode;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
};

const FLAT: Partial<Record<Variant, { fill: string; text: string; border?: string }>> = {
  primary: { fill: colors.primary, text: colors.white },
  secondary: { fill: colors.elevated, text: colors.white },
  inverse: { fill: colors.white, text: colors.black },
  ghost: { fill: 'transparent', text: colors.white, border: colors.border },
  neutral: { fill: '#BBBBBB', text: colors.black, border: '#DADADA' },
};

export function Button({
  label,
  variant = 'primary',
  loading = false,
  fullWidth,
  icon,
  trailing,
  disabled,
  onPressIn,
  onPressOut,
  style,
  labelStyle,
  ...rest
}: ButtonProps) {
  const flat = FLAT[variant];
  const inactive = Boolean(disabled) || loading;
  const scale = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const textColor = flat?.text ?? colors.white;

  const content = loading ? (
    <ActivityIndicator color={textColor} />
  ) : (
    <View style={styles.content}>
      {icon}
      <Text
        variant="button"
        color={textColor}
        style={[variant === 'neutral' && styles.bold, variant === 'station' || variant === 'outline' ? styles.heavy : null, labelStyle]}
        numberOfLines={variant === 'station' || variant === 'outline' ? 1 : undefined}
      >
        {label}
      </Text>
      {trailing}
    </View>
  );

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPressIn={(e) => {
        if (!inactive) scale.value = withTiming(variant === 'blue' ? 0.98 : 0.97, { duration: motion.fast });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.value = withTiming(1, { duration: motion.fast });
        onPressOut?.(e);
      }}
      style={[
        pressStyle,
        flat
          ? [styles.flat, { backgroundColor: flat.fill, borderColor: flat.border, borderWidth: flat.border ? 1 : 0 }]
          : [styles.rimmed, { borderColor: variant === 'blue' ? BLUE_BORDER : variant === 'outline' ? colors.white : STATION_BORDER }],
        // Flat buttons also fade while loading; the gradient ones only when disabled, as before.
        (flat ? inactive : disabled) && styles.faded,
        (fullWidth ?? Boolean(flat)) ? styles.stretch : fullWidth === false && styles.auto,
        style,
      ]}
      {...rest}
    >
      {variant === 'blue' ? (
        <LinearGradient colors={[...BLUE_GRADIENT]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[styles.inner, styles.innerBlue]}>
          {content}
        </LinearGradient>
      ) : variant === 'station' ? (
        <LinearGradient colors={[...STATION_GRADIENT]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={styles.inner}>
          {content}
        </LinearGradient>
      ) : variant === 'outline' ? (
        <View style={[styles.inner, styles.black]}>{content}</View>
      ) : (
        <View style={styles.flatContent}>{content}</View>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  flat: {
    borderRadius: radius.button,
    minHeight: 56,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flatContent: {
    minHeight: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rimmed: {
    borderRadius: radius.button + 4,
    borderWidth: 2,
    overflow: 'hidden',
  },
  inner: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[4],
  },
  innerBlue: {
    paddingHorizontal: spacing[5],
  },
  black: {
    backgroundColor: colors.black,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
  },
  bold: {
    fontWeight: '700',
  },
  heavy: {
    fontWeight: '800',
  },
  faded: {
    opacity: 0.45,
  },
  stretch: {
    alignSelf: 'stretch',
  },
  auto: {
    alignSelf: 'auto',
  },
});
