import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { LocalDate } from '../../../../core/date/LocalDate';
import { AppRelease } from '../../../../core/updates/AppRelease';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppCard } from '../../../../shared/components/AppCard';
import { AppProgressBar } from '../../../../shared/components/AppProgressBar';
import { AppSwitchRow } from '../../../../shared/components/AppSwitchRow';
import { theme } from '../../../../shared/theme/theme';
import { formatClockTime, plainReleaseNotes } from '../releaseNotes';
import { UpdatePhase, useAppUpdateStore } from '../useAppUpdateStore';

const COLLAPSED_NOTE_LINES = 6;

const releaseOf = (phase: UpdatePhase): AppRelease | null => ('release' in phase ? phase.release : null);

/** Settings card "Updates": installed version, check, download and install. */
export const UpdatesCard: React.FC = () => {
  const { t, i18n } = useTranslation('updates');
  const services = useAppServices();
  const { installedVersion, phase, loadInstalledVersion, check, install } = useAppUpdateStore();
  const [notesExpanded, setNotesExpanded] = useState(false);
  const [automaticCheck, setAutomaticCheck] = useState<boolean | null>(null);

  useFocusEffect(useCallback(() => {
    void loadInstalledVersion(services);
    void services.updates.getPreferences.execute().then((preferences) => setAutomaticCheck(preferences.automaticCheck)).catch(() => undefined);
  }, [loadInstalledVersion, services]));

  const changeAutomaticCheck = (enabled: boolean) => {
    setAutomaticCheck(enabled);
    void services.updates.setAutomaticCheck.execute(enabled).catch(() => setAutomaticCheck(!enabled));
  };

  const release = releaseOf(phase);
  const canInstall = services.updates.canInstallApks && release?.apk !== null;
  const notes = release ? plainReleaseNotes(release.notes) : '';
  const publishedOn = release?.publishedAt
    ? (() => {
      try {
        return LocalDate.parse(release.publishedAt.slice(0, 10)).formatDisplay(i18n.language);
      } catch {
        return null;
      }
    })()
    : null;

  const installRelease = (target: AppRelease) => void install(services, target);
  const openReleasePage = (target: AppRelease) => void services.updates.openReleasePage.execute(target).catch(() => undefined);

  return (
    <AppCard style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">{t('title')}</Text>
      {installedVersion && <Text style={styles.hint}>{t('installedVersion', { version: installedVersion })}</Text>}

      {phase.kind === 'up_to_date' && <Text style={styles.status}>{t('upToDate', { version: phase.latestVersion })}</Text>}
      {phase.kind === 'check_failed' && <Text style={styles.error}>{checkFailureText(t, phase)}</Text>}

      {release && (
        <View style={styles.release}>
          <Text style={styles.status}>{t('available', { version: release.version })}</Text>
          {publishedOn && <Text style={styles.hint}>{t('publishedOn', { date: publishedOn })}</Text>}
          {notes.length > 0 && (
            <View style={styles.notes}>
              <Text style={styles.label}>{t('notes')}</Text>
              <Text style={styles.notesText} numberOfLines={notesExpanded ? undefined : COLLAPSED_NOTE_LINES}>{notes}</Text>
              <Pressable
                onPress={() => setNotesExpanded((value) => !value)}
                accessibilityRole="button"
                hitSlop={8}
                style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
              >
                <Text style={styles.link}>{notesExpanded ? t('showLess') : t('showMore')}</Text>
              </Pressable>
            </View>
          )}
          {!release.apk && <Text style={styles.hint}>{t('noApk')}</Text>}

          {phase.kind === 'downloading' && (
            <View style={styles.progress}>
              <AppProgressBar percent={phase.percent} accessibilityLabel={t('downloadingAccessibility')} />
              <Text style={styles.hint}>{t('downloading', { percent: phase.percent })}</Text>
            </View>
          )}
          {phase.kind === 'installing' && <Text style={styles.hint}>{t('installing')}</Text>}
          {phase.kind === 'permission_required' && (
            <View style={styles.permission}>
              <Text style={styles.label}>{t('permissionTitle')}</Text>
              <Text style={styles.hint}>{t('permissionBody')}</Text>
              <AppButton
                title={t('openPermission')}
                variant="secondary"
                onPress={() => void services.updates.openInstallPermissionSettings.execute().catch(() => undefined)}
                style={styles.action}
              />
            </View>
          )}
          {phase.kind === 'install_failed' && <Text style={styles.error}>{t(`errors.${phase.reason}`)}</Text>}

          <View style={styles.actions}>
            {canInstall ? (
              <AppButton
                title={t('downloadAndInstall')}
                onPress={() => installRelease(release)}
                loading={phase.kind === 'downloading'}
                disabled={phase.kind === 'downloading'}
                style={styles.action}
              />
            ) : null}
            <AppButton
              title={t('openReleasePage')}
              variant={canInstall ? 'ghost' : 'primary'}
              onPress={() => openReleasePage(release)}
              style={styles.action}
            />
          </View>
        </View>
      )}

      <AppButton
        title={phase.kind === 'checking' ? t('checking') : t('check')}
        variant="secondary"
        onPress={() => void check(services)}
        loading={phase.kind === 'checking'}
        disabled={phase.kind === 'checking' || phase.kind === 'downloading'}
        style={styles.action}
      />
      {automaticCheck !== null && (
        <AppSwitchRow label={t('autoCheck')} hint={t('autoCheckHint')} value={automaticCheck} onValueChange={changeAutomaticCheck} />
      )}
    </AppCard>
  );
};

function checkFailureText(t: (key: string, options?: Record<string, unknown>) => string, phase: Extract<UpdatePhase, { kind: 'check_failed' }>): string {
  if (phase.reason === 'rate_limited') {
    const time = phase.retryAt ? formatClockTime(phase.retryAt) : null;
    return time ? t('errors.rate_limited', { time }) : t('errors.rate_limitedNoTime');
  }
  return t(`errors.${phase.reason}`);
}

const styles = StyleSheet.create({
  card: {
    gap: theme.spacing.sm,
  },
  title: {
    color: theme.colors.textPrimary,
    ...theme.typography.h3,
  },
  label: {
    color: theme.colors.textPrimary,
    ...theme.typography.captionMedium,
  },
  hint: {
    color: theme.colors.textSecondary,
    ...theme.typography.caption,
  },
  status: {
    color: theme.colors.textPrimary,
    ...theme.typography.bodyMedium,
  },
  error: {
    color: theme.colors.danger,
    ...theme.typography.caption,
  },
  release: {
    gap: theme.spacing.sm,
  },
  notes: {
    gap: theme.spacing.xs,
    padding: theme.spacing.sm,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.surfaceMuted,
  },
  notesText: {
    color: theme.colors.textPrimary,
    ...theme.typography.caption,
  },
  toggle: {
    alignSelf: 'flex-start',
    minHeight: 48,
    justifyContent: 'center',
  },
  link: {
    color: theme.colors.primaryDark,
    ...theme.typography.captionMedium,
  },
  pressed: {
    opacity: 0.7,
  },
  progress: {
    gap: theme.spacing.xs,
  },
  permission: {
    gap: theme.spacing.xs,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  action: {
    flexGrow: 1,
    flexBasis: 160,
    minHeight: 48,
  },
});
