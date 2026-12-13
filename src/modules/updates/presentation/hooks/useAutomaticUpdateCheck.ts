import { useNavigation } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useTranslation } from 'react-i18next';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { RootTabParamList } from '../../../../app/navigation/types';
import { useForegroundTask } from '../../../../shared/hooks/useForegroundTask';
import { useSnackbarStore } from '../../../../shared/presentation/useSnackbarStore';
import { useAppUpdateStore } from '../useAppUpdateStore';

/** The use case allows one check a day; this only decides how often to ask it. */
const POLL_INTERVAL_MS = 60 * 60_000;

/**
 * Optional daily update check while the app is open. A new version is
 * announced once, discreetly, with a shortcut to the Updates card.
 */
export function useAutomaticUpdateCheck(): void {
  const { t } = useTranslation('updates');
  const services = useAppServices();
  const navigation = useNavigation<BottomTabNavigationProp<RootTabParamList>>();

  useForegroundTask(() => {
    void services.updates.runAutomaticCheck.execute().then((outcome) => {
      if (!outcome.ran) return;
      useAppUpdateStore.getState().receive(services, outcome.result, { background: true });
      if (outcome.notify && outcome.result.status === 'available') {
        useSnackbarStore.getState().show({
          text: t('availableSnackbar', { version: outcome.result.release.version }),
          actionLabel: t('see'),
          onAction: () => navigation.navigate('Settings'),
        });
      }
    }).catch(() => undefined);
  }, POLL_INTERVAL_MS);
}
