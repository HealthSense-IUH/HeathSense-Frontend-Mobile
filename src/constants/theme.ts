/**
 * HealthSense Design System Tokens
 * Derived from Stitch Project 'HealthSense' (Clinical Clarity & Modern Pulse)
 * Specified in DESIGN.md
 */

export const THEME = {
  colors: {
    // Primary Brand (Illustration Sky-Doctor Blue)
    primary: '#1877D2',
    primaryM3: '#145EA8',
    primaryContainer: '#1877D2',
    onPrimary: '#FFFFFF',
    primaryFixed: '#DBEAFE',
    primaryFixedDim: '#B1D4FF',
    onPrimaryFixed: '#0E294B',

    // Secondary Brand (Illustration Teal-Sky)
    secondary: '#1CA3C8',
    secondaryM3: '#0E7490',
    secondaryContainer: '#67E0F9',
    onSecondary: '#FFFFFF',
    secondaryFixed: '#DDF6FD',
    secondaryFixedDim: '#7DD3FC',

    // Tertiary / Normal Flora (Illustration Mint-Leaf Green)
    tertiary: '#16A37A',
    tertiaryM3: '#0F7A5B',
    tertiaryContainer: '#10946E',
    onTertiary: '#FFFFFF',
    tertiaryFixed: '#D1F7E7',
    tertiaryFixedDim: '#6EE7B7',

    // Warm Illustration Accents (Coral Peach, Sunlit Marigold, Soft Lavender)
    coral: '#F26B5B',
    coralSoft: '#FFF1EE',
    marigold: '#F5B041',
    marigoldSoft: '#FFF8E7',
    lavender: '#8B74E8',
    lavenderSoft: '#F3F0FF',

    // Status / Clinical Tiers
    statusNormal: '#16A37A',
    statusWarning: '#F59E0B',
    statusCritical: '#E54D58',
    statusUncertain: '#64748B',

    // Error & Critical (Warm Coral Alert / AFib)
    error: '#C93440',
    errorCoral: '#F26B5B',
    onError: '#FFFFFF',
    errorContainer: '#FFE4E0',
    onErrorContainer: '#8F1D24',

    // Canvas, Surfaces & Cards (Warm Mint-Ivory harmonizing with illustrations)
    canvas: '#F5FBF8',
    canvasAlt: '#F8FCF9',
    card: '#FFFFFF',
    surfaceDim: '#D4EDE4',
    surfaceContainerLowest: '#FFFFFF',
    surfaceContainerLow: '#EDF8F3',
    surfaceContainer: '#E4F4EE',
    surfaceContainerHigh: '#DCF0E8',
    surfaceContainerHighest: '#D1EAE0',
    surfaceVariant: '#E1F0FA',

    // Text & Slate Neutrals
    textPrimary: '#132A42',
    textSlate900: '#132A42',
    textSecondary: '#46586C',
    textMuted: '#64748B',
    textLight: '#94A3B8',

    // Borders & Outlines
    outline: '#728394',
    outlineVariant: '#C7DBD4',
    borderSubtle: '#E0ECE8',
  },

  status: {
    NORMAL: {
      color: '#10B981',
      bg: '#ECFDF5',
      border: '#A7F3D0',
      label: 'Bình thường',
      shortLabel: 'Nhịp xoang đều',
    },
    AFIB_SUSPECTED: {
      color: '#F59E0B',
      bg: '#FFFBEB',
      border: '#FDE68A',
      label: 'Nghi ngờ rung tâm nhĩ',
      shortLabel: 'Nghi ngờ AFib',
    },
    AFIB_RISK: {
      color: '#EF4444',
      bg: '#FEF2F2',
      border: '#FECACA',
      label: 'Nguy cơ rung tâm nhĩ',
      shortLabel: 'Rung nhĩ (AFib)',
    },
    UNCERTAIN: {
      color: '#64748B',
      bg: '#F8FAFC',
      border: '#E2E8F0',
      label: 'Không xác định / Không rõ ràng',
      shortLabel: 'Không chắc chắn',
    },
  },

  layout: {
    screenMargin: 20, // 1.25rem (px-5)
    cardPadding: 20,  // 1.25rem
    cardPaddingCompact: 16, // 1rem
    dockHeight: 72,   // 4.5rem
    fabSize: 56,      // 56x56px circular
  },

  radii: {
    sm: 4,
    md: 12,
    lg: 16,
    xl: 24,
    full: 9999,
  },

  shadows: {
    card: {
      shadowColor: 'rgba(15, 23, 42, 0.05)',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 1,
      shadowRadius: 16,
      elevation: 2,
    },
    fab: {
      shadowColor: 'rgba(13, 110, 253, 0.35)',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 1,
      shadowRadius: 24,
      elevation: 8,
    },
  },
} as const;

