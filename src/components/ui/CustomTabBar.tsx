import { Dimensions, Text, View } from 'react-native';
import { router } from 'expo-router';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { HeartPulse } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { Box } from '@/components/ui/box';
import { HStack } from '@/components/ui/hstack';
import { Pressable } from '@/components/ui/pressable';
import { THEME } from '@/constants/theme';

const { width } = Dimensions.get('window');

export function CustomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { t } = useTranslation();
  const tabHeight = THEME.layout.dockHeight;
  // Chừa vùng an toàn phía dưới (thanh điều hướng Android / home indicator iOS) để thanh tab không nằm đè lên
  const { bottom: bottomInset } = useSafeAreaInsets();
  const barHeight = tabHeight + bottomInset;

  // Cutout shape calculations
  const center = width / 2;
  const cw = 38; // half width of the cutout
  const cd = 32; // depth of the cutout

  const path = `
    M 0 0
    L ${center - cw - 25} 0
    C ${center - cw} 0, ${center - cw} ${cd}, ${center} ${cd}
    C ${center + cw} ${cd}, ${center + cw} 0, ${center + cw + 25} 0
    L ${width} 0
    L ${width} ${barHeight}
    L 0 ${barHeight}
    Z
  `;

  const renderTab = (route: (typeof state.routes)[number], realIndex: number) => {
    const { options } = descriptors[route.key];
    const isFocused = state.index === realIndex;
    const color = isFocused ? THEME.colors.primary : '#64748B';
    const label = typeof options.title === 'string' ? options.title : route.name;

    return (
      <Pressable
        key={route.key}
        onPress={() => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!isFocused && !event.defaultPrevented) navigation.navigate(route.name);
        }}
        className="flex-1 items-center justify-center py-1.5 active:opacity-70"
      >
        <View
          className="items-center justify-center px-3 py-1 rounded-full"
          style={{ backgroundColor: isFocused ? '#E6F3FE' : 'transparent' }}
        >
          {options.tabBarIcon ? options.tabBarIcon({ color, size: 21, focused: isFocused }) : null}
        </View>
        <Text
          className="text-[10px] mt-0.5"
          style={{ color, fontWeight: isFocused ? '700' : '500' }}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <HStack className="absolute bottom-0 w-full" style={{ height: barHeight, paddingBottom: bottomInset }}>
      {/* Background SVG */}
      <Box className="absolute top-0 left-0 right-0 bottom-0" style={{ boxShadow: '0 -4px 16px rgba(19, 42, 66, 0.06)' }}>
        <Svg width={width} height={barHeight} viewBox={`0 0 ${width} ${barHeight}`}>
          <Path d={path} fill={THEME.colors.card} />
        </Svg>
      </Box>

      {/* FAB - Centered AFib Measure button in warm coral-rose matching AFibScreeningCard */}
      <Box className="absolute w-full items-center justify-center" style={{ top: -26, zIndex: 10, elevation: 10, pointerEvents: 'box-none' }}>
        <Pressable
          className="active:opacity-85"
          hitSlop={8}
          style={{
            width: THEME.layout.fabSize,
            height: THEME.layout.fabSize,
            borderRadius: 28,
            overflow: 'hidden',
            borderWidth: 3,
            borderColor: '#FFFFFF',
            boxShadow: '0 6px 16px rgba(242, 107, 91, 0.38)',
          }}
          onPress={() => router.push('/afib-measure' as any)}
          accessibilityLabel={t('tabs.measure')}
        >
          <LinearGradient
            colors={['#F47A68', '#E95A63']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
          >
            <HeartPulse color="#FFFFFF" size={25} strokeWidth={2.3} />
          </LinearGradient>
        </Pressable>
      </Box>

      {/* Tabs Layout */}
      <HStack className="flex-1 items-center justify-between px-2 z-0">
        {state.routes.slice(0, 2).map((route: (typeof state.routes)[number], index: number) => renderTab(route, index))}

        {/* Spacer for FAB */}
        <Box style={{ width: THEME.layout.fabSize + 12 }} />

        {state.routes.slice(2, 4).map((route: (typeof state.routes)[number], index: number) => renderTab(route, index + 2))}
      </HStack>
    </HStack>
  );
}
