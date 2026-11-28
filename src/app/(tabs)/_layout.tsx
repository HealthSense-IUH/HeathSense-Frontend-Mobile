import { Tabs } from 'expo-router';
import { History, Home, Settings, Stethoscope } from 'lucide-react-native';
import { CustomTabBar } from '@/components/ui/CustomTabBar';
import { useTranslation } from 'react-i18next';

export default function TabLayout() {
  const { t } = useTranslation();
  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.home'),
          tabBarIcon: ({ color, size }) => <Home color={color} size={size} strokeWidth={2.2} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: t('tabs.history'),
          tabBarIcon: ({ color, size }) => <History color={color} size={size} strokeWidth={2.2} />,
        }}
      />
      <Tabs.Screen
        name="consultation"
        options={{
          title: t('tabs.consultation'),
          tabBarIcon: ({ color, size }) => <Stethoscope color={color} size={size} strokeWidth={2.2} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('tabs.settings'),
          tabBarIcon: ({ color, size }) => <Settings color={color} size={size} strokeWidth={2.2} />,
        }}
      />
    </Tabs>
  );
}
