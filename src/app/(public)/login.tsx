import React, { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar as RNStatusBar,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, ArrowRight, HeartPulse, UserPlus } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/services/authentication/authStore';
import { useBleStore } from '@/services/ble-management/bleStore';
import { LoginForm } from '@/components/features/auth/LoginForm';
import { LoginRequest } from '@/types/authentication';
import { LanguageFlagButton } from '@/components/ui/LanguageSwitch';
import {
  AuthIllustrationCarousel,
  type AuthCarouselSlide,
} from '@/components/illustrations/LifestyleShowcase';

const BRAND = '#2B6CB0';
const CANVAS = '#EFF3F6';

function AmbientGlow() {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
      <Svg width={300} height={300} style={{ position: 'absolute', top: -110, right: -110 }}>
        <Defs>
          <RadialGradient id="glowBlue" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={BRAND} stopOpacity={0.16} />
            <Stop offset="1" stopColor={BRAND} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={150} cy={150} r={150} fill="url(#glowBlue)" />
      </Svg>
      <Svg width={260} height={260} style={{ position: 'absolute', top: '30%', left: -130 }}>
        <Defs>
          <RadialGradient id="glowCyan" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#ACEDFF" stopOpacity={0.5} />
            <Stop offset="1" stopColor="#ACEDFF" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={130} cy={130} r={130} fill="url(#glowCyan)" />
      </Svg>
    </View>
  );
}

export default function LoginScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { login, isLoading, error, clearError } = useAuthStore();
  const canGoBack = router.canGoBack();

  // 'welcome' = carousel minh hoạ + nút Login/Register; 'form' = slide mượt sang form đăng nhập
  const [step, setStep] = useState<'welcome' | 'form'>('welcome');
  const [slideAnim] = useState(() => new Animated.Value(0));
  const [androidKeyboardHeight, setAndroidKeyboardHeight] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const showSub = Keyboard.addListener('keyboardDidShow', (event) => {
      setAndroidKeyboardHeight(event.endCoordinates?.height ?? 0);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setAndroidKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const topInset = Math.max(insets.top, Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 24) : 0);
  const bottomInset = Math.max(insets.bottom, 16);

  const slides = useMemo<AuthCarouselSlide[]>(
    () => [
      {
        key: 'family',
        art: 'familyPark',
        tone: 'primary',
        badge: t('lifestyle.authCarousel.slides.family.badge'),
        title: t('lifestyle.authCarousel.slides.family.title'),
        description: t('lifestyle.authCarousel.slides.family.description'),
      },
      {
        key: 'screening',
        art: 'friendsYoga',
        tone: 'cyan',
        badge: t('lifestyle.authCarousel.slides.screening.badge'),
        title: t('lifestyle.authCarousel.slides.screening.title'),
        description: t('lifestyle.authCarousel.slides.screening.description'),
      },
      {
        key: 'nutrition',
        art: 'familyPicnic',
        tone: 'success',
        badge: t('lifestyle.authCarousel.slides.nutrition.badge'),
        title: t('lifestyle.authCarousel.slides.nutrition.title'),
        description: t('lifestyle.authCarousel.slides.nutrition.description'),
      },
      {
        key: 'doctors',
        art: 'doctorTeamCare',
        tone: 'primary',
        badge: t('lifestyle.authCarousel.slides.doctors.badge'),
        title: t('lifestyle.authCarousel.slides.doctors.title'),
        description: t('lifestyle.authCarousel.slides.doctors.description'),
      },
      {
        key: 'habits',
        art: 'familyGardening',
        tone: 'warning',
        badge: t('lifestyle.authCarousel.slides.habits.badge'),
        title: t('lifestyle.authCarousel.slides.habits.title'),
        description: t('lifestyle.authCarousel.slides.habits.description'),
      },
      {
        key: 'community',
        art: 'friendsParkTea',
        tone: 'success',
        badge: t('lifestyle.authCarousel.slides.community.badge'),
        title: t('lifestyle.authCarousel.slides.community.title'),
        description: t('lifestyle.authCarousel.slides.community.description'),
      },
    ],
    [t]
  );

  const goToStep = (target: 'welcome' | 'form') => {
    setStep(target);
    Animated.timing(slideAnim, {
      toValue: target === 'form' ? 1 : 0,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const handleBackPress = () => {
    if (step === 'form') {
      clearError();
      goToStep('welcome');
      return;
    }
    if (canGoBack) {
      router.back();
    }
  };

  const handleLogin = async (data: LoginRequest) => {
    clearError();
    try {
      await login(data);
      const knownDevice = useBleStore.getState().knownDevice;
      if (knownDevice) {
        router.replace('/(tabs)' as any);
      } else {
        router.replace('/(public)/scan' as any);
      }
    } catch (err: any) {
      console.warn('[LoginScreen] Login error:', err.message);
    }
  };

  const translateX = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -width],
  });

  const showBackButton = step === 'form' || canGoBack;

  return (
    <View style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
      <StatusBar style="dark" />
      <LinearGradient
        colors={step === 'welcome' ? ['#FFFFFF', '#FFFFFF', '#F2FAF6'] : [CANVAS, CANVAS]}
        locations={step === 'welcome' ? [0, 0.58, 1] : [0, 1]}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
      />
      {step === 'form' ? <AmbientGlow /> : null}
      <View
        style={{
          flex: 1,
          paddingTop: topInset,
          paddingBottom: androidKeyboardHeight > 0 ? 0 : bottomInset,
        }}
      >
        {/* Header cố định phía trên: Nút quay lại + Logo + Đổi ngôn ngữ */}
        <View className="flex-row items-center justify-between px-5 pt-2 pb-3">
          {showBackButton ? (
            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                handleBackPress();
              }}
              accessibilityLabel={t('actions.back')}
              className="w-10 h-10 rounded-full bg-white items-center justify-center active:opacity-80"
              style={{ boxShadow: '0 1px 3px rgba(15, 23, 42, 0.08)' }}
            >
              <ArrowLeft size={22} color="#0B1C30" />
            </Pressable>
          ) : (
            <View className="w-10 h-10" />
          )}

          <View
            className="flex-row items-center rounded-full px-3 py-1"
            style={{ gap: 6, backgroundColor: 'rgba(255, 255, 255, 0.85)', boxShadow: '0 1px 3px rgba(15, 23, 42, 0.08)' }}
          >
            <View className="w-6 h-6 rounded-full items-center justify-center" style={{ backgroundColor: BRAND }}>
              <HeartPulse size={15} color="#FFFFFF" />
            </View>
            <Text className="text-lg font-semibold tracking-tight" style={{ color: '#0B1C30' }}>
              Health<Text className="font-bold" style={{ color: BRAND }}>Sense</Text>
            </Text>
          </View>

          <LanguageFlagButton />
        </View>

        {/* 2 trang trượt ngang: [0] Carousel minh hoạ + CTA | [1] Form Đăng nhập */}
        <View style={{ flex: 1, overflow: 'hidden' }}>
          <Animated.View
            style={{
              flex: 1,
              flexDirection: 'row',
              width: width * 2,
              transform: [{ translateX }],
            }}
          >
            {/* PANE 1: Giới thiệu full màn hình (không bọc card) + Nút Login / Register phía dưới */}
            <View style={{ width, flex: 1, justifyContent: 'space-between', paddingBottom: 16 }}>
              <View style={{ flex: 1, justifyContent: 'center' }}>
                <AuthIllustrationCarousel slides={slides} paused={step !== 'welcome'} />
              </View>

              <View style={{ gap: 10, paddingHorizontal: 20 }} className="pt-4">
                <Pressable
                  onPress={() => goToStep('form')}
                  className="rounded-2xl overflow-hidden active:opacity-90"
                  style={{ boxShadow: '0 8px 20px rgba(13, 110, 253, 0.28)' }}
                >
                  <LinearGradient
                    colors={['#0D6EFD', '#1D4ED8']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    className="h-13 py-3.5 px-5 flex-row items-center justify-center"
                    style={{ gap: 8 }}
                  >
                    <Text className="text-white text-base font-bold tracking-tight">
                      {t('lifestyle.authCarousel.loginCta')}
                    </Text>
                    <ArrowRight size={18} color="#FFFFFF" strokeWidth={2.4} />
                  </LinearGradient>
                </Pressable>

                <Pressable
                  onPress={() => router.push('/(public)/register' as any)}
                  className="h-13 py-3.5 px-5 rounded-2xl bg-white border border-slate-200 flex-row items-center justify-center active:opacity-80"
                  style={{ gap: 8, boxShadow: '0 2px 8px rgba(15, 23, 42, 0.05)' }}
                >
                  <UserPlus size={17} color="#0D6EFD" strokeWidth={2.2} />
                  <Text className="text-slate-800 text-sm font-bold">
                    {t('lifestyle.authCarousel.registerCta')}
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* PANE 2: Form Đăng nhập gọn sạch (không banner thừa, tự đẩy lên khi mở bàn phím) */}
            <KeyboardAvoidingView
              style={{ width, flex: 1 }}
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              keyboardVerticalOffset={Platform.OS === 'ios' ? topInset + 56 : 0}
            >
              <ScrollView
                contentContainerStyle={{
                  flexGrow: 1,
                  paddingHorizontal: 24,
                  paddingTop: 12,
                  paddingBottom: 32,
                  justifyContent: androidKeyboardHeight > 0 ? 'flex-start' : 'center',
                }}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <LoginForm
                  onSubmit={handleLogin}
                  isLoading={isLoading}
                  error={error}
                  onNavigateToRegister={() => router.push('/(public)/register' as any)}
                />
                {androidKeyboardHeight > 0 ? <View style={{ height: androidKeyboardHeight }} /> : null}
              </ScrollView>
            </KeyboardAvoidingView>
          </Animated.View>
        </View>
      </View>
    </View>
  );
}
