import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleProp,
  TextStyle,
  ViewStyle,
} from 'react-native';
import { theme } from '../theme/theme';
import { useUiScale } from '../../app/providers/UiScaleProvider';
import { useTranslation } from 'react-i18next';
import XLgIcon from 'react-native-bootstrap-icons/icons/x-lg';

export interface AppModalProps {
  readonly visible: boolean;
  readonly title: string;
  readonly onClose: () => void;
  readonly children: React.ReactNode;
  /** Optional fixed actions kept visible above the keyboard. */
  readonly footer?: React.ReactNode;
  readonly footerStyle?: StyleProp<ViewStyle>;
  /** Optional layout override for a focused modal without scaling its content. */
  readonly bodyContentStyle?: StyleProp<ViewStyle>;
  /** Optional container layout override for focused compact modal flows. */
  readonly contentContainerStyle?: StyleProp<ViewStyle>;
  /** Percentage of the available width used by the card before UI scaling. */
  readonly widthPercent?: number;
  /** Optional header density override for compact presentation flows. */
  readonly headerStyle?: StyleProp<ViewStyle>;
  readonly titleStyle?: StyleProp<TextStyle>;
  readonly scrollEnabled?: boolean;
  readonly onShow?: () => void;
}

export const AppModal: React.FC<AppModalProps> = ({
  visible,
  title,
  onClose,
  children,
  footer,
  footerStyle,
  bodyContentStyle,
  contentContainerStyle,
  widthPercent = 100,
  headerStyle,
  titleStyle,
  scrollEnabled = true,
  onShow,
}) => {
  const { scale } = useUiScale();
  const { t } = useTranslation('common');

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      onShow={onShow}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        enabled={Platform.OS === 'ios'}
        style={styles.overlay}
      >
        <View
          style={[
            styles.contentContainer,
            {
              width: `${Math.min(Math.max(widthPercent, 1), 100) / scale}%`,
              transform: [{ scale }],
            },
            contentContainerStyle,
          ]}
        >
          <View style={[styles.header, headerStyle]}>
            <Text style={[styles.title, titleStyle]}>{title}</Text>
            <TouchableOpacity
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t('actions.close')}
              style={styles.closeButton}
            >
              <XLgIcon
                width={18}
                height={18}
                fill={theme.colors.textSecondary}
                pointerEvents="none"
              />
            </TouchableOpacity>
          </View>
          <ScrollView
            style={styles.body}
            contentContainerStyle={[styles.bodyContent, bodyContentStyle]}
            scrollEnabled={scrollEnabled}
            keyboardShouldPersistTaps="always"
            keyboardDismissMode="none"
            showsVerticalScrollIndicator={scrollEnabled}
            persistentScrollbar={Platform.OS === 'android' && scrollEnabled}
            nestedScrollEnabled
            automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          >
            {children}
          </ScrollView>
          {footer ? <View style={[styles.footer, footerStyle]}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: theme.colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing.md,
  },
  contentContainer: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.xl,
    width: '100%',
    maxHeight: '100%',
    flexShrink: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
  title: {
    ...theme.typography.h2,
    color: theme.colors.textPrimary,
    flex: 1,
    marginRight: theme.spacing.sm,
  },
  closeButton: {
    width: 44,
    height: 44,
    marginVertical: -theme.spacing.sm,
    marginRight: -theme.spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flexShrink: 1,
    minHeight: 0,
  },
  bodyContent: {
    padding: theme.spacing.lg,
    flexGrow: 0,
  },
  footer: {
    flexShrink: 0,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.lg,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
    backgroundColor: theme.colors.surface,
  },
});
