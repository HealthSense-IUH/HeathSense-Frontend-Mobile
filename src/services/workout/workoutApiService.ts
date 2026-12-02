import axiosClient from '@/utils/axiosClient';
import { ApiResponse } from '@/types/authentication';
import {
  WorkoutSession,
  WeeklyStatsSummary,
  DailyActivityStats,
} from './workoutTypes';

export const workoutApiService = {
  /**
   * Lưu phiên tập luyện lên Backend Database
   */
  async saveSession(session: WorkoutSession): Promise<WorkoutSession> {
    try {
      const payload = {
        exerciseCode: session.exerciseId,
        exerciseName: session.exerciseName,
        category: session.category,
        trackingType: session.trackingType,
        iconName: session.iconName,
        startedAt: new Date(session.startedAt).toISOString(),
        endedAt: new Date(session.endedAt).toISOString(),
        durationSeconds: session.durationSeconds,
        caloriesBurned: session.caloriesBurned,
        totalCalories: session.totalCalories,
        distanceMeters: session.distanceKm ? Math.round(session.distanceKm * 1000) : undefined,
        avgSpeedKmh: session.avgSpeedKmh,
        totalSteps: session.totalSteps,
        completedSets: session.completedSets,
        targetType: session.targetType,
        targetValue: session.targetValue,
        gpxTrackJson: session.gpsTrack ? JSON.stringify(session.gpsTrack) : undefined,
        isHeartRateMonitored: session.isHeartRateMonitored,
        avgHeartRate: session.avgHeartRate,
        maxHeartRate: session.maxHeartRate,
        note: session.note,
      };

      const res = await axiosClient.post<ApiResponse<any>>('/api/workouts/sessions', payload);
      return (res.data?.data || res.data) as WorkoutSession;
    } catch (error) {
      console.warn('API saveSession failed, session remains in local MMKV:', error);
      throw error;
    }
  },

  /**
   * Lấy lịch sử các phiên tập luyện
   */
  async getSessions(
    page = 0,
    size = 15,
    from?: string,
    to?: string
  ): Promise<{ content: WorkoutSession[]; totalElements: number }> {
    const params: Record<string, any> = { page, size };
    if (from) params.from = from;
    if (to) params.to = to;
    const res = await axiosClient.get<ApiResponse<any>>('/api/workouts/sessions', {
      params,
    });
    const pageData = res.data?.data || res.data;
    return {
      content: (pageData?.content || []) as WorkoutSession[],
      totalElements: pageData?.totalElements || 0,
    };
  },

  /**
   * Lấy thống kê tuần
   */
  async getWeeklyStats(referenceDate?: string, timezone = 'Asia/Ho_Chi_Minh'): Promise<WeeklyStatsSummary> {
    const res = await axiosClient.get<ApiResponse<WeeklyStatsSummary>>('/api/workouts/stats/weekly', {
      params: { referenceDate, timezone },
    });
    return (res.data?.data || res.data) as WeeklyStatsSummary;
  },

  /**
   * Lấy số liệu hoạt động hàng ngày (Vòng 3 chỉ số + Tải tim mạch)
   */
  async getDailyActivity(date?: string, timezone = 'Asia/Ho_Chi_Minh'): Promise<DailyActivityStats> {
    const res = await axiosClient.get<ApiResponse<DailyActivityStats>>('/api/workouts/stats/daily', {
      params: { date, timezone },
    });
    return (res.data?.data || res.data) as DailyActivityStats;
  },

  /**
   * Đồng bộ dữ liệu số bước chân lên Backend Server
   */
  async syncStepData(data: {
    date: string;
    totalSteps: number;
    distanceMeters?: number;
    caloriesBurned?: number;
    activeMinutes?: number;
    targetSteps?: number;
    hourlySteps?: { hour: number; steps: number }[];
    deviceSource?: string;
  }): Promise<any> {
    const res = await axiosClient.post<ApiResponse<any>>('/api/workouts/steps/sync', data);
    return res.data?.data || res.data;
  },

  /**
   * Lấy chi tiết số bước theo ngày (24 giờ + Calo + Quãng đường)
   */
  async getDailyStepDetail(date?: string, timezone = 'Asia/Ho_Chi_Minh'): Promise<any> {
    const res = await axiosClient.get<ApiResponse<any>>('/api/workouts/steps/daily', {
      params: { date, timezone },
    });
    return res.data?.data || res.data;
  },

  /**
   * Lấy lịch sử số bước 7 ngày + So sánh cộng đồng
   */
  async getStepHistory(offset = 0, timezone = 'Asia/Ho_Chi_Minh'): Promise<any> {
    const res = await axiosClient.get<ApiResponse<any>>('/api/workouts/steps/history', {
      params: { offset, timezone },
    });
    return res.data?.data || res.data;
  },

  /**
   * Cập nhật mục tiêu số bước cá nhân
   */
  async updateStepGoal(targetSteps: number): Promise<void> {
    await axiosClient.put<ApiResponse<void>>('/api/workouts/steps/goal', { targetSteps });
  },
};
