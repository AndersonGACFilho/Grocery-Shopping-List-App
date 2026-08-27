import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppModal } from './AppModal';
import { theme } from '../theme/theme';

export const AppLanguageSelector: React.FC = () => {
  const { t, i18n } = useTranslation(['settings']);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem('@yur-market/language').then((saved) => {
      if (!active) return;
      const detected = Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase().startsWith('en') ? 'en' : 'pt-BR';
      const language = saved === 'en' || saved === 'pt-BR' ? saved : detected;
      if (i18n.language !== language) void i18n.changeLanguage(language);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [i18n]);

  const selectLanguage = (language: 'pt-BR' | 'en') => {
    i18n.changeLanguage(language);
    void AsyncStorage.setItem('@yur-market/language', language);
    setIsOpen(false);
  };

  return (
    <>
      <TouchableOpacity
        style={styles.trigger}
        onPress={() => setIsOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t('languageSection', { ns: 'settings' })}
      >
        <Text style={styles.flag}>{i18n.language === 'en' ? '🇺🇸' : '🇧🇷'}</Text>
      </TouchableOpacity>

      <AppModal
        visible={isOpen}
        title={t('languageSection', { ns: 'settings' })}
        onClose={() => setIsOpen(false)}
      >
        <TouchableOpacity
          style={[styles.option, i18n.language === 'pt-BR' && styles.optionActive]}
          onPress={() => selectLanguage('pt-BR')}
        >
          <Text style={styles.optionFlag}>🇧🇷</Text>
          <Text style={styles.optionText}>Português (Brasil)</Text>
          {i18n.language === 'pt-BR' && <Text style={styles.optionCheck}>✓</Text>}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.option, i18n.language === 'en' && styles.optionActive]}
          onPress={() => selectLanguage('en')}
        >
          <Text style={styles.optionFlag}>🇺🇸</Text>
          <Text style={styles.optionText}>English</Text>
          {i18n.language === 'en' && <Text style={styles.optionCheck}>✓</Text>}
        </TouchableOpacity>
      </AppModal>
    </>
  );
};

const styles = StyleSheet.create({
  trigger: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flag: { fontSize: 21 },
  option: {
    minHeight: 54,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
  },
  optionActive: {
    backgroundColor: theme.colors.primaryLight,
    borderColor: theme.colors.primary,
  },
  optionFlag: { fontSize: 22, marginRight: theme.spacing.sm },
  optionText: { ...theme.typography.body, color: theme.colors.textPrimary, flex: 1 },
  optionCheck: { ...theme.typography.bodyBold, color: theme.colors.primary },
});
