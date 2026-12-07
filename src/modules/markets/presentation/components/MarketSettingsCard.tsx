import React, { useCallback, useState } from 'react';
import { Linking, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useTranslation } from 'react-i18next';
import { formatMonthDisplay } from '../../../../core/date/LocalDate';
import { LocationFailureReason, LocationPermission, LocationUnavailableError } from '../../../../core/domain/Location';
import { IpcaRegion } from '../../../../core/pricing/InflationIndexProvider';
import { NATIONAL_REGION } from '../../../../core/pricing/Deflator';
import { PRICING_CONFIG } from '../../../../core/pricing/pricingConfig';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { RootTabParamList } from '../../../../app/navigation/types';
import { AppButton } from '../../../../shared/components/AppButton';
import { AppCard } from '../../../../shared/components/AppCard';
import { AppModal } from '../../../../shared/components/AppModal';
import { SegmentedControl } from '../../../../shared/components/SegmentedControl';
import { useSnackbarStore } from '../../../../shared/presentation/useSnackbarStore';
import { theme } from '../../../../shared/theme/theme';
import { IpcaCoverage } from '../../application/IpcaMappingUseCases';
import { HOME_MAX_ACCURACY_METERS, HOME_RADIUS_METERS, MarketSettings, NEARBY_RADIUS_OPTIONS, NearbyRadius } from '../../application/MarketSettingsUseCases';
import { useComparisonAreaStore } from '../useComparisonAreaStore';
import { ComparisonRadiusSetting } from './ComparisonRadiusSetting';

/** Why "Mark as Home" could not read the position, one message per cause. */
const HOME_FAILURE_KEYS: Record<LocationFailureReason, string> = {
  permission: 'settings.homePermission',
  disabled: 'settings.homeDisabled',
  timeout: 'settings.homeTimeout',
  unavailable: 'settings.homeFailed',
};

/** Settings card "Markets and prices". */
export const MarketSettingsCard: React.FC = () => {
  const { t } = useTranslation('markets');
  const services = useAppServices();
  const navigation = useNavigation<BottomTabNavigationProp<RootTabParamList>>();
  const showSnackbar = useSnackbarStore((state) => state.show);
  const [settings, setSettings] = useState<MarketSettings | null>(null);
  const [coverage, setCoverage] = useState<IpcaCoverage | null>(null);
  const [permission, setPermission] = useState<LocationPermission | null>(null);
  const [regions, setRegions] = useState<ReadonlyArray<IpcaRegion> | null>(null);
  const [isRegionPickerOpen, setIsRegionPickerOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const load = useCallback(() => {
    void services.markets.getSettings.execute().then(setSettings).catch(() => undefined);
    void services.markets.getIpcaCoverage.execute().then(setCoverage).catch(() => undefined);
    void services.location.checkPermission().then(setPermission).catch(() => undefined);
  }, [services]);

  useFocusEffect(load);

  const invalidateComparisonArea = useComparisonAreaStore((state) => state.invalidate);

  const update = async (changes: Partial<MarketSettings>) => {
    await services.markets.updateSettings.execute(changes);
    // The radius and Home move the comparison area: comparison screens refresh at once (no refit).
    if (changes.comparisonRadiusKm !== undefined || changes.home !== undefined) invalidateComparisonArea();
    load();
  };

  const refresh = async () => {
    setIsRefreshing(true);
    const result = await services.markets.refreshInflationIndex.execute({ force: true }).catch(() => null);
    setIsRefreshing(false);
    showSnackbar({ text: result?.status === 'updated' ? t('settings.refreshed') : t('settings.refreshFailed') });
    load();
  };

  const showHomeFailure = (reason: LocationFailureReason) => {
    if (reason === 'permission') {
      showSnackbar({ text: t(HOME_FAILURE_KEYS.permission), actionLabel: t('settings.openSettings'), onAction: () => void Linking.openSettings() });
      return;
    }
    showSnackbar({ text: t(HOME_FAILURE_KEYS[reason]) });
  };

  const markHome = async () => {
    const value = permission === 'granted' ? permission : await services.location.requestPermission().catch((): LocationPermission => 'denied');
    setPermission(value);
    if (value !== 'granted') {
      showHomeFailure('permission');
      return;
    }
    const fix = await services.location.getCurrentPosition().catch((error: unknown) => {
      showHomeFailure(error instanceof LocationUnavailableError ? error.reason : 'unavailable');
      return null;
    });
    if (!fix) return;
    if (fix.accuracyMeters > HOME_MAX_ACCURACY_METERS) {
      showSnackbar({ text: t('settings.homeImprecise', { meters: Math.round(fix.accuracyMeters) }) });
      return;
    }
    await update({ home: { center: { latitude: fix.latitude, longitude: fix.longitude }, radiusMeters: HOME_RADIUS_METERS } });
  };

  const openRegions = () => {
    setRegions(null);
    setIsRegionPickerOpen(true);
    void services.markets.getIpcaRegions.execute().then(setRegions).catch(() => setRegions([]));
  };

  const chooseRegion = async (region: string) => {
    setIsRegionPickerOpen(false);
    await update({ ipcaRegion: region });
    // The new region needs its own rates.
    void services.markets.refreshInflationIndex.execute({ force: true }).then(load).catch(() => undefined);
  };

  if (!settings) return null;
  const regionName = settings.ipcaRegion === NATIONAL_REGION
    ? t('settings.national')
    : regions?.find((region) => region.id === settings.ipcaRegion)?.name ?? settings.ipcaRegion;

  return (
    <AppCard style={styles.card}>
      <Text style={styles.title}>{t('settings.title')}</Text>

      <Text style={styles.label}>{t('settings.radius')}</Text>
      <SegmentedControl<string>
        options={NEARBY_RADIUS_OPTIONS.map((meters) => ({ value: String(meters), label: t('settings.radiusOption', { meters }) }))}
        value={String(settings.nearbyRadiusMeters)}
        onChange={(value) => void update({ nearbyRadiusMeters: Number(value) as NearbyRadius })}
        accessibilityLabel={t('settings.radius')}
      />

      <ComparisonRadiusSetting value={settings.comparisonRadiusKm} onChange={(comparisonRadiusKm) => void update({ comparisonRadiusKm })} />

      <View style={styles.switchRow}>
        <View style={styles.switchText}>
          <Text style={styles.label}>{t('settings.osm')}</Text>
          <Text style={styles.hint}>{t('settings.osmHint')}</Text>
        </View>
        <Switch
          value={settings.osmConsent === true}
          onValueChange={(osmConsent) => void update({ osmConsent })}
          accessibilityLabel={t('settings.osm')}
          trackColor={{ false: theme.colors.border, true: theme.colors.primaryLight }}
          thumbColor={settings.osmConsent ? theme.colors.primary : theme.colors.surface}
        />
      </View>

      <Text style={styles.label}>{t('settings.home')}</Text>
      <Text style={styles.hint}>{settings.home ? t('settings.homeSet') : t('settings.homeNotSet')} · {t('settings.homeHint')}</Text>
      <View style={styles.actions}>
        <AppButton title={t('settings.markHome')} size="sm" variant="secondary" onPress={() => void markHome()} style={styles.action} />
        {settings.home && <AppButton title={t('settings.clearHome')} size="sm" variant="ghost" onPress={() => void update({ home: null })} style={styles.action} />}
      </View>
      {permission && <Text style={styles.hint}>{t('settings.permission', { status: t(`settings.permissionStatus.${permission}`) })}</Text>}

      <Text style={styles.label}>{t('settings.inflation')}</Text>
      <Text style={styles.hint}>
        {coverage?.latestOfficialMonth
          ? t('settings.inflationStatus', { month: formatMonthDisplay(coverage.latestOfficialMonth) })
          : t('settings.inflationDefault', { rate: PRICING_CONFIG.deflator.defaultMonthlyRatePercent })}
      </Text>
      {coverage?.hasClassification && (
        <Text style={styles.hint}>{t('review.coverage', { product: coverage.byProduct, category: coverage.byCategory, aggregate: coverage.byAggregate })}</Text>
      )}
      <Pressable onPress={openRegions} accessibilityRole="button" style={({ pressed }) => [styles.selector, pressed && styles.pressed]}>
        <Text style={styles.hint}>{t('settings.region')}</Text>
        <Text style={styles.value}>{regionName}</Text>
      </Pressable>
      <View style={styles.actions}>
        <AppButton title={t('settings.refresh')} size="sm" variant="secondary" loading={isRefreshing} onPress={() => void refresh()} style={styles.action} />
        <AppButton
          title={t('settings.review')}
          size="sm"
          variant="ghost"
          onPress={() => navigation.navigate('Products', { screen: 'IpcaMappingReview' })}
          style={styles.action}
        />
      </View>

      <AppModal visible={isRegionPickerOpen} title={t('settings.region')} onClose={() => setIsRegionPickerOpen(false)}>
        {[{ id: NATIONAL_REGION, name: t('settings.national') }, ...(regions ?? [])].map((region) => (
          <Pressable
            key={region.id}
            onPress={() => void chooseRegion(region.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: region.id === settings.ipcaRegion }}
            style={({ pressed }) => [styles.option, pressed && styles.pressed]}
          >
            <Text style={[styles.value, region.id === settings.ipcaRegion && styles.selected]}>{region.name}</Text>
          </Pressable>
        ))}
        {regions !== null && regions.length === 0 && <Text style={styles.hint}>{t('settings.regionsUnavailable')}</Text>}
      </AppModal>
    </AppCard>
  );
};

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
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    minHeight: 48,
  },
  switchText: {
    flex: 1,
    gap: 2,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  action: {
    flexGrow: 1,
    flexBasis: 140,
    minHeight: 48,
  },
  selector: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
  },
  pressed: {
    opacity: 0.7,
  },
  value: {
    color: theme.colors.textPrimary,
    ...theme.typography.body,
  },
  selected: {
    color: theme.colors.primaryDark,
    ...theme.typography.bodyBold,
  },
  option: {
    minHeight: 48,
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
  },
});
