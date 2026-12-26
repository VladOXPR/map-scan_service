import { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Button, Text } from '@/components/ui';
import { motion, spacing } from '@/theme';
import type { PendingGift } from './api';

/** Christmas red; the confetti and text are picked to read on it. */
const CHRISTMAS_RED = '#B3121D';
const PIECES = 90;
const CONFETTI_COLORS = ['#FFFFFF', '#F5C542', '#1FA35B', '#FFD9DE', '#E8E8E8', '#7BD389'];

/** How long the title takes to "write" itself, and when it starts. */
const WRITE_MS = 2200;
const WRITE_DELAY_MS = 350;
/** Soft edge at the pen tip so the letters ink in rather than being cut. */
const PEN_EDGE = 28;
const TITLE_SIZE = 58;
const TITLE_LINE = 76;

/** A cursive the phone already has: Snell Roundhand on iOS (no font to ship), an italic serif elsewhere. */
const SCRIPT_FONT = Platform.select({
  ios: { fontFamily: 'SnellRoundhand-Bold' },
  default: { fontFamily: 'serif', fontStyle: 'italic' as const },
});

type Piece = {
  x: number;
  size: number;
  color: string;
  delay: number;
  duration: number;
  sway: number;
  spin: number;
  round: boolean;
};

function makePieces(width: number): Piece[] {
  return Array.from({ length: PIECES }, (_, i) => ({
    x: Math.random() * width,
    size: 6 + Math.random() * 8,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    // The first burst falls together; the rest keep drifting down behind the text.
    delay: i < 45 ? Math.random() * 400 : 600 + Math.random() * 2400,
    duration: 2600 + Math.random() * 2200,
    sway: (Math.random() - 0.5) * 120,
    spin: (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 720),
    round: Math.random() < 0.3,
  }));
}

function ConfettiPiece({ piece, height }: { piece: Piece; height: number }) {
  const t = useSharedValue(0);

  useEffect(() => {
    t.value = withDelay(
      piece.delay,
      withRepeat(withTiming(1, { duration: piece.duration, easing: Easing.in(Easing.quad) }), 3, false),
    );
  }, [piece, t]);

  const style = useAnimatedStyle(() => ({
    opacity: t.value === 0 ? 0 : 1,
    transform: [
      { translateX: piece.x + Math.sin(t.value * Math.PI * 2) * piece.sway },
      { translateY: -40 + t.value * (height + 80) },
      { rotate: `${t.value * piece.spin}deg` },
      { rotateX: `${t.value * piece.spin * 0.6}deg` },
    ],
  }));

  return (
    <Animated.View
      style={[
        styles.piece,
        {
          width: piece.size,
          height: piece.round ? piece.size : piece.size * 0.45,
          borderRadius: piece.round ? piece.size / 2 : 1,
          backgroundColor: piece.color,
        },
        style,
      ]}
    />
  );
}

/**
 * The title written out left to right at pen speed: the words sit in a box whose
 * width grows from nothing, with a red feather at the moving edge. Measured once
 * unwrapped at full size, then scaled down to fit the screen.
 */
function WrittenTitle({ text, maxWidth }: { text: string; maxWidth: number }) {
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const progress = useSharedValue(0);

  const scale = natural ? Math.min(1, maxWidth / natural.width) : 1;
  const width = natural ? Math.ceil(natural.width * scale) + 2 : 0;
  const height = natural ? Math.ceil(natural.height * scale) : 0;

  useEffect(() => {
    if (!natural) return;
    progress.value = withDelay(
      WRITE_DELAY_MS,
      withTiming(1, { duration: WRITE_MS, easing: Easing.bezier(0.45, 0.05, 0.55, 0.95) }),
    );
  }, [natural, progress]);

  const reveal = useAnimatedStyle(() => ({ width: progress.value * (width + PEN_EDGE) }));
  const edge = useAnimatedStyle(() => ({ opacity: progress.value >= 1 ? 0 : 1 }));
  const sized = { fontSize: TITLE_SIZE * scale, lineHeight: TITLE_LINE * scale };

  return (
    <>
      {/* Off-screen and unwrapped: only its size is used. */}
      <View style={styles.measureBox} pointerEvents="none">
        <Text
          style={[styles.title, styles.measure]}
          onLayout={(e) => natural ?? setNatural({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
        >
          {text}
        </Text>
      </View>
      {natural ? (
        <View style={{ width, height }}>
          <Animated.View style={[styles.clip, { height }, reveal]}>
            <Text style={[styles.title, sized, { width }]} numberOfLines={1}>
              {text}
            </Text>
            <Animated.View style={[styles.penEdge, edge]}>
              <LinearGradient
                colors={['rgba(179,18,29,0)', CHRISTMAS_RED]}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          </Animated.View>
        </View>
      ) : (
        <View style={{ height: TITLE_LINE }} />
      )}
    </>
  );
}

type GiftCelebrationProps = {
  gift: PendingGift;
  onDone: () => void;
};

/** Full-screen "Merry Christmas!" with confetti: CUUB gifted this number the Pass. */
export function GiftCelebration({ gift, onDone }: GiftCelebrationProps) {
  const { width, height } = useWindowDimensions();
  const pieces = useMemo(() => makePieces(width), [width]);
  const afterTitle = WRITE_DELAY_MS + WRITE_MS;

  return (
    <Animated.View entering={FadeIn.duration(motion.slow)} exiting={FadeOut.duration(motion.slow)} style={styles.root}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {pieces.map((piece, i) => (
          <ConfettiPiece key={i} piece={piece} height={height} />
        ))}
      </View>

      <View style={styles.content}>
        <View style={styles.copy}>
          <Animated.View entering={FadeInDown.duration(motion.slow)}>
            <Text style={styles.tree}>🎄</Text>
          </Animated.View>
          <WrittenTitle text={gift.title} maxWidth={width - spacing[6] * 2} />
          <Animated.View entering={FadeInDown.delay(afterTitle - 300).duration(motion.slow)} style={styles.copy}>
            <Text center style={styles.message}>
              {gift.message}
            </Text>
            <Text center style={styles.detail}>
              Your CUUB Pass is on us. Unlock a power bank at any CUUB station at no extra charge.
            </Text>
          </Animated.View>
        </View>

        <Animated.View entering={FadeInDown.delay(afterTitle).duration(motion.slow)}>
          <Button variant="neutral" label="Start charging" onPress={onDone} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    zIndex: 60,
    backgroundColor: CHRISTMAS_RED,
  },
  piece: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing[6],
    gap: spacing[8],
  },
  copy: {
    alignItems: 'center',
    gap: spacing[3],
  },
  tree: {
    fontSize: 64,
    lineHeight: 76,
  },
  title: {
    ...SCRIPT_FONT,
    color: '#FFFFFF',
    fontSize: TITLE_SIZE,
    lineHeight: TITLE_LINE,
    paddingHorizontal: 4,
    textAlign: 'left',
    flexShrink: 0,
  },
  measureBox: {
    position: 'absolute',
    top: -1000,
    left: 0,
    width: 2000,
    flexDirection: 'row',
    opacity: 0,
  },
  measure: {
    alignSelf: 'flex-start',
  },
  clip: {
    overflow: 'hidden',
    flexDirection: 'row',
  },
  penEdge: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: PEN_EDGE,
  },
  message: {
    color: '#FFFFFF',
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
  },
  detail: {
    color: 'rgba(255,255,255,0.82)',
  },
});
