export const colors = {
  primary: '#0F9F72',
  primaryDark: '#087A57',
  primaryLight: '#E1F5EC',
  background: '#F7F7F2',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F3EE',
  card: '#FFFEFB',
  textPrimary: '#17201D',
  textSecondary: '#66716D',
  textMuted: '#99A29E',
  border: '#E2E6E1',
  borderLight: '#EEF0EC',
  success: '#0F9F72',
  warning: '#D99114',
  warningLight: '#FFF3D8',
  danger: '#D94A4A',
  dangerLight: '#FCE8E6',
  accent: '#337D73',
  accentLight: '#E3F1EE',
  overlay: 'rgba(23, 32, 29, 0.48)',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const typography = {
  display: { fontSize: 34, fontWeight: '700' as const, lineHeight: 40, letterSpacing: -0.8 },
  h1: { fontSize: 28, fontWeight: '700' as const, lineHeight: 34, letterSpacing: -0.4 },
  h2: { fontSize: 21, fontWeight: '700' as const, lineHeight: 27, letterSpacing: -0.2 },
  h3: { fontSize: 17, fontWeight: '600' as const, lineHeight: 23 },
  body: { fontSize: 15, fontWeight: '400' as const, lineHeight: 20 },
  bodyMedium: { fontSize: 15, fontWeight: '500' as const, lineHeight: 20 },
  bodyBold: { fontSize: 15, fontWeight: '600' as const, lineHeight: 20 },
  caption: { fontSize: 13, fontWeight: '400' as const, lineHeight: 18 },
  captionMedium: { fontSize: 13, fontWeight: '500' as const, lineHeight: 18 },
  badge: { fontSize: 12, fontWeight: '600' as const, lineHeight: 16 },
};

export const radius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 18,
  xl: 26,
  full: 9999,
};

export const shadows = {
  subtle: {
    shadowColor: '#17201D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  floating: {
    shadowColor: '#17201D',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 8,
  },
};

export const layout = {
  screenGutter: spacing.md,
  tabBarClearance: 112,
  contentMaxWidth: 720,
};

export const theme = {
  colors,
  spacing,
  typography,
  radius,
  shadows,
  layout,
};
