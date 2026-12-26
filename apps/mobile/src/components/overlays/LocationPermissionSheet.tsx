import { StyleSheet, View } from 'react-native';
import { Button, Text, BottomSheet } from '@/components/ui';
import { spacing } from '@/theme';

type LocationPermissionSheetProps = {
  visible: boolean;
  loading?: boolean;
  onContinue: () => void;
};

export function LocationPermissionSheet({
  visible,
  loading = false,
  onContinue,
}: LocationPermissionSheetProps) {

  return (
    <BottomSheet visible={visible} onClose={() => {
        if (!loading) onContinue();
      }} backdropCloses={false}>
          <Text variant="title" style={styles.title}>
            Share your location
          </Text>
          <Text muted style={styles.body}>
            CUUB uses your location to show nearby battery stations and center
            the map on you.
          </Text>

          <View style={styles.actions}>
            <Button
              label="Continue"
              variant="inverse"
              fullWidth
              loading={loading}
              onPress={onContinue}
            />
          </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: {
    marginBottom: spacing[1],
  },
  body: {
    lineHeight: 20,
    marginBottom: spacing[2],
  },
  actions: {
    gap: spacing[2],
  },
});
