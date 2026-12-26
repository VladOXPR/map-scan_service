import { Pressable, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from './Text';
import { colors, gradients, radius, spacing } from '@/theme';

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** On a white page: white at rest, a gradient when picked. */
  light?: boolean;
  /** The light chip's colors when picked, left to right. Default: the app's blue. */
  gradient?: readonly [string, string];
};

/** Selectable pill: dark at rest, light grey when picked (or the light version, for white pages). */
export function Chip({ label, selected, onPress, light = false, gradient = gradients.cta }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.chip,
        selected && styles.chipSelected,
        light && (selected ? [styles.lightSelected, { borderColor: gradient[0] }] : styles.light),
      ]}
    >
      {light && selected ? (
        <LinearGradient
          colors={[...gradient]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <Text
        variant="caption"
        color={selected === light ? colors.white : colors.black}
        style={[styles.label, selected && styles.labelSelected]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: {
    backgroundColor: '#BBBBBB',
    borderColor: '#DADADA',
  },
  light: {
    backgroundColor: colors.white,
    borderColor: '#DADADA',
  },
  lightSelected: {
    overflow: 'hidden',
  },
  label: {
    fontWeight: '600',
  },
  labelSelected: {
    fontWeight: '700',
  },
});
