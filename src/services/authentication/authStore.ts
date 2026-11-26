import { create } from 'zustand';
import {
  clearStoredTokens,
  getProfileApi,
  getStoredTokens,
  getStoredUser,
  loginApi,
  logoutApi,
  mobileRefreshApi,
  registerApi,
  updateProfileApi,
} from './index';
import { setOnAuthFailed } from '@/utils/axiosClient';
import { queryClient } from '@/utils/queryClient';
import { LoginRequest, RegisterRequest, UserSession } from '@/types/authentication';
import i18n from '@/i18n';

type AuthState = {
  user: UserSession | null;
  isAuthenticated: boolean;
  isInitialized: boolean;
  isLoading: boolean;
  error: string | null;
  initializeAuth: () => Promise<void>;
  login: (data: LoginRequest) => Promise<void>;
  register: (data: RegisterRequest) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (user: UserSession) => void;
  clearUser: () => void;
  clearError: () => void;
};

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  isInitialized: false,
  isLoading: false,
  error: null,

  login: async (data: LoginRequest) => {
    set({ isLoading: true, error: null });
    try {
      const response = await loginApi(data);
      set({ 
        user: response.userSession || null, 
        isAuthenticated: true, 
        isLoading: false 
      });
    } catch (error: any) {
      const serverMessage = error?.response?.data?.message;
      set({
        error: serverMessage || error.message || i18n.t('auth:errors.loginFailed'),
        isLoading: false,
      });
      throw error;
    }
  },

  register: async (data: RegisterRequest) => {
    set({ isLoading: true, error: null });
    try {
      await registerApi(data);
      set({ isLoading: false });
    } catch (error: any) {
      const serverMessage = error?.response?.data?.message;
      set({
        error: serverMessage || error.message || i18n.t('auth:errors.registerFailed'),
        isLoading: false,
      });
      throw error;
    }
  },

  logout: async () => {
    set({ isLoading: true, error: null });
    try {
      await logoutApi();
      set({ user: null, isAuthenticated: false, isLoading: false });
    } catch (error: any) {
      set({ user: null, isAuthenticated: false, isLoading: false });
      console.warn('[authStore] Logout error:', error);
    }
  },

  initializeAuth: async () => {
    try {
      set({ isLoading: true });
      const { accessToken, refreshToken, sessionId } = await getStoredTokens();
      let user = await getStoredUser();

      if (accessToken && user) {
        // Xác thực lại phiên với Redis qua refresh nếu có refreshToken + sessionId:
        // nếu Redis đã bị xóa/thu hồi phiên (401/403/400), dọn sạch SecureStore ngay thay vì giữ trạng thái đăng nhập giả.
        if (refreshToken && sessionId) {
          try {
            const refreshed = await mobileRefreshApi({ refreshToken, sessionId });
            if (refreshed?.userSession) {
              user = refreshed.userSession;
            }
          } catch (err: any) {
            const status = err?.response?.status;
            if (status === 401 || status === 403 || status === 400) {
              await clearStoredTokens();
              queryClient.clear();
              set({
                user: null,
                isAuthenticated: false,
                isInitialized: true,
                isLoading: false,
                error: null,
              });
              return;
            }
            // Nếu chỉ lỗi mạng tạm thời (offline), vẫn cho mở app bằng session đã lưu
            console.warn('[authStore] Startup session refresh skipped (offline/transient):', err?.message || err);
          }
        }

        set({
          user,
          isAuthenticated: true,
          isInitialized: true,
          isLoading: false,
        });

        // Background update profile info & sync timezone
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        updateProfileApi({ timezone: tz })
          .then((updatedUser) => {
            if (updatedUser) {
              set({ user: updatedUser });
            }
          })
          .catch((err) => {
            console.warn('[authStore] Failed to sync timezone:', err?.message || err);
            // Fallback to getProfileApi if timezone update fails
            getProfileApi().then((u) => u && set({ user: u })).catch(() => {});
          });
      } else {
        await clearStoredTokens();
        set({
          user: null,
          isAuthenticated: false,
          isInitialized: true,
          isLoading: false,
        });
      }
    } catch {
      set({
        user: null,
        isAuthenticated: false,
        isInitialized: true,
        isLoading: false,
      });
    }
  },

  setUser: (user: UserSession) => set({
    user,
    isAuthenticated: true,
    error: null,
  }),

  clearUser: () => set({
    user: null,
    isAuthenticated: false,
    error: null,
  }),

  clearError: () => set({ error: null }),
}));

// Cleanly clear store & React Query cache if token refresh permanently fails
setOnAuthFailed(() => {
  queryClient.clear();
  useAuthStore.getState().clearUser();
});
