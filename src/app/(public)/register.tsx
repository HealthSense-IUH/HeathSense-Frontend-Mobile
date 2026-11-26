import React from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { HeartPulse } from 'lucide-react-native';
import { useAuthStore } from '@/services/authentication/authStore';
import { RegisterForm } from '@/components/features/auth/RegisterForm';
import { RegisterRequest } from '@/types/authentication';
import { AuthWelcomeBanner } from '@/components/illustrations/LifestyleShowcase';

const BRAND = '#2B6CB0';
const CANVAS = '#EFF3F6';

export default function RegisterScreen() {
  const { t } = useTranslation('auth');
  const router = useRouter();
  const { register, isLoading, error, clearError } = useAuthStore();

  const handleRegister = async (data: RegisterRequest) => {
    clearError();
    try {
      await register(data);
      Alert.alert(
        t('register.successTitle'),
        t('register.successMessage'),
        [
          {
            text: t('register.loginNow'),
            onPress: () => router.replace('/(public)/login' as any),
          },
        ]
      );
    } catch (err: any) {
      console.warn('[RegisterScreen] Register error:', err.message);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: CANVAS }}>
      <StatusBar style="dark" />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right', 'bottom']}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingVertical: 20, justifyContent: 'center' }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Brand Header đồng bộ với Login */}
            <View className="items-center mb-4">
              <View
                className="flex-row items-center rounded-full px-3 py-1.5"
                style={{ gap: 6, backgroundColor: 'rgba(255, 255, 255, 0.85)', boxShadow: '0 1px 3px rgba(15, 23, 42, 0.08)' }}
              >
                <View className="w-6 h-6 rounded-full items-center justify-center" style={{ backgroundColor: BRAND }}>
                  <HeartPulse size={15} color="#FFFFFF" />
                </View>
                <Text className="text-lg font-semibold tracking-tight" style={{ color: '#0B1C30' }}>
                  Health<Text className="font-bold" style={{ color: BRAND }}>Sense</Text>
                </Text>
              </View>
              <Text className="text-xs text-slate-500 mt-1.5">
                {t('register.screenSubtitle')}
              </Text>
            </View>

            <AuthWelcomeBanner
              art="babyParentsLove"
              eyebrow={t('common:lifestyle.banners.register.eyebrow')}
              title={t('common:lifestyle.banners.register.title')}
              description={t('common:lifestyle.banners.register.description')}
            />

            {/* RegisterForm component */}
            <View className="items-center w-full">
              <RegisterForm
                onSubmit={handleRegister}
                isLoading={isLoading}
                error={error}
                onNavigateToLogin={() => router.replace('/(public)/login' as any)}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
