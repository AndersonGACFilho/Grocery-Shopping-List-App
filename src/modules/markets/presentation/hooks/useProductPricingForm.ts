import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MeasureUnit, PackageUnit, Product } from '../../../../core/domain/entities';
import { useAppServices } from '../../../../app/providers/AppServicesProvider';
import { formatDecimalInput, parsePositiveDecimal } from '../../../../shared/utils/quantity';

export interface ProductPricingFormState {
  readonly measureUnit: MeasureUnit;
  readonly packageSizeText: string;
  readonly packageUnit: PackageUnit;
  readonly ipcaCategoryId: string | null;
}

const EMPTY: ProductPricingFormState = { measureUnit: 'un', packageSizeText: '', packageUnit: 'g', ipcaCategoryId: null };

export interface ProductPricingForm {
  readonly state: ProductPricingFormState;
  readonly change: (patch: Partial<ProductPricingFormState>) => void;
  readonly reset: (product: Product | null) => void;
  readonly isPickerOpen: boolean;
  readonly setPickerOpen: (open: boolean) => void;
  /** Validation message for the package content, before saving. */
  readonly validate: () => string | null;
  /** Saves unit, package and IPCA node of a product that was just created or updated. */
  readonly save: (productId: string) => Promise<void>;
}

/** The price comparison part of the product form (extends ProductFormModal by composition). */
export function useProductPricingForm(): ProductPricingForm {
  const { t, i18n } = useTranslation('markets');
  const services = useAppServices();
  const [state, setState] = useState<ProductPricingFormState>(EMPTY);
  const [initial, setInitial] = useState<Product | null>(null);
  const [isPickerOpen, setPickerOpen] = useState(false);

  const reset = (product: Product | null) => {
    setInitial(product);
    setPickerOpen(false);
    setState(product ? {
      measureUnit: product.measureUnit ?? 'un',
      packageSizeText: formatDecimalInput(product.packageSize, i18n.language),
      packageUnit: product.packageUnit ?? 'g',
      ipcaCategoryId: product.ipcaCategoryId ?? null,
    } : EMPTY);
  };

  const packageSize = () => (state.measureUnit === 'un' ? parsePositiveDecimal(state.packageSizeText) : null);

  const validate = () => {
    const hasText = state.measureUnit === 'un' && state.packageSizeText.trim() !== '';
    return hasText && packageSize() === null ? t('measure.invalidPackage') : null;
  };

  const save = async (productId: string) => {
    const size = packageSize();
    await services.markets.setProductMeasure.execute(productId, {
      measureUnit: state.measureUnit,
      packageSize: size,
      packageUnit: size === null ? null : state.packageUnit,
    });
    if ((initial?.ipcaCategoryId ?? null) !== state.ipcaCategoryId) {
      await services.markets.setProductIpcaCategory.execute(productId, state.ipcaCategoryId);
      // A newly used node needs its rates: fetched in the background when online.
      void services.markets.refreshInflationIndex.execute().catch(() => undefined);
    }
  };

  return {
    state,
    change: (patch) => setState((current) => ({ ...current, ...patch })),
    reset,
    isPickerOpen,
    setPickerOpen,
    validate,
    save,
  };
}
