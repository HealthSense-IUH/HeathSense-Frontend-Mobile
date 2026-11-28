import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { AlertTriangle, RotateCcw } from 'lucide-react-native';
import i18n from '@/i18n';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

/**
 * Top-level error boundary so unexpected render errors show a clean recovery screen
 * instead of terminating the entire app.
 */
export class AppErrorBoundary extends React.Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    const message = error instanceof Error ? error.message : null;
    return { hasError: true, errorMessage: message };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    if (__DEV__) {
      console.error('[AppErrorBoundary] Uncaught UI error:', error, info.componentStack);
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isVi = i18n.language?.startsWith('vi');
    const title = isVi ? 'Đã xảy ra sự cố hiển thị' : 'Something went wrong';
    const description = isVi
      ? 'Ứng dụng gặp lỗi không mong muốn. Nhấn nút bên dưới để khôi phục lại màn hình.'
      : 'An unexpected display error occurred. Tap below to recover.';
    const retryLabel = isVi ? 'Thử lại' : 'Try again';

    return (
      <View className="flex-1 bg-[#F2F5FA] items-center justify-center px-6">
        <View className="w-full max-w-sm rounded-3xl bg-white border border-slate-200 p-6 items-center">
          <View className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 items-center justify-center mb-4">
            <AlertTriangle size={28} color="#E11D48" />
          </View>
          <Text className="text-lg font-extrabold text-slate-900 text-center">{title}</Text>
          <Text className="text-xs text-slate-600 text-center leading-5 mt-2">{description}</Text>
          {__DEV__ && this.state.errorMessage ? (
            <View className="w-full mt-3 rounded-xl bg-slate-100 px-3 py-2">
              <Text className="text-[11px] font-mono text-slate-700" numberOfLines={4}>
                {this.state.errorMessage}
              </Text>
            </View>
          ) : null}
          <Pressable
            onPress={this.handleReset}
            className="mt-5 w-full h-11 rounded-xl bg-primary flex-row items-center justify-center active:opacity-85"
            style={{ gap: 8 }}
          >
            <RotateCcw size={16} color="#FFFFFF" />
            <Text className="text-sm font-bold text-white">{retryLabel}</Text>
          </Pressable>
        </View>
      </View>
    );
  }
}
