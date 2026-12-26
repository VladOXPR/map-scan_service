import { StyleSheet, View } from 'react-native';
import { Button, Text, BottomSheet } from '@/components/ui';
import { spacing } from '@/theme';

type CreateAccountSheetProps = {
  visible: boolean;
  onCreateAccount: () => void;
  onNotNow: () => void;
};

/** Optional first-run prompt — map stays usable via Not now. */
export function CreateAccountSheet({
  visible,
  onCreateAccount,
  onNotNow,
}: CreateAccountSheetProps) {

  return (
    <BottomSheet visible={visible} onClose={onNotNow}>
          <Text variant="title" style={styles.title}>
            Create a CUUB account?
          </Text>
          <Text muted style={styles.body}>
            Sign in with your phone number to save your account for future
            features. You can keep exploring stations without an account.
          </Text>

          <View style={styles.actions}>
            <Button
              label="Create account"
              variant="neutral"
              fullWidth
              onPress={onCreateAccount}
            />
            <Button
              label="Not now"
              variant="ghost"
              fullWidth
              onPress={onNotNow}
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
