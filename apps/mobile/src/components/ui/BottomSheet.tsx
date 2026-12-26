import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, spacing } from '@/theme';

type BottomSheetProps = {
  visible: boolean;
  /** Back button, and a tap on the dim area unless `backdropCloses` is false. */
  onClose: () => void;
  backdropCloses?: boolean;
  /** Lift the sheet above the keyboard (sheets with a text field). */
  keyboard?: boolean;
  /** Cap the height at 88% of the screen (sheets that scroll). */
  tall?: boolean;
  /** Padding and gap for the content. Default: 20 around, 12 between. */
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/** The dark sheet that rises from the bottom over a dimmed screen. Every bottom sheet in the app uses it. */
export function BottomSheet({
  visible,
  onClose,
  backdropCloses = true,
  keyboard = false,
  tall = false,
  style,
  children,
}: BottomSheetProps) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const Root = keyboard ? KeyboardAvoidingView : View;

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <Root style={styles.root} behavior={keyboard && Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={backdropCloses ? onClose : undefined} />
        <View
          style={[
            styles.sheet,
            style,
            tall && { maxHeight: height * 0.88 },
            { paddingBottom: Math.max(insets.bottom, spacing[5]) },
          ]}
        >
          {children}
        </View>
      </Root>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    backgroundColor: colors.panel,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing[5],
    paddingTop: spacing[5],
    gap: spacing[3],
  },
});
