# HealthSense Frontend Mobile

## Tiếng Việt

**HealthSense Frontend Mobile** là ứng dụng di động theo dõi sức khỏe tim mạch và vận động trong hệ sinh thái HealthSense, được xây dựng bằng **React Native 0.86**, **Expo SDK 57**, **Expo Router**, **Gluestack UI v5** và **NativeWind v5**. Ứng dụng kết nối trực tiếp với vòng đeo tay **HealthSense (Seeed Studio XIAO nRF52840 Sense, quảng bá `HuyWatch_XXXX`)** qua Bluetooth Low Energy (BLE) để tầm soát rung nhĩ (AFib), đo tức thời BPM/SpO₂, tiếp nhận cảnh báo té ngã SOS, theo dõi tập luyện và dinh dưỡng.

### Chức năng chính
- **Kết nối BLE & Tầm soát AFib (72 giây):** Tự động tìm, ghép nối và khôi phục kết nối BLE; ghi 72 giây sóng PPG 100 Hz (khớp Pha 1 75 giây trên firmware), kiểm soát thời gian hồi phục tim 10 phút sau tập luyện, tải file `.csv` lên MinIO/S3 qua Presigned URL và hiển thị kết luận mô hình V6C Stacking + Global Rule V2 (5 cửa sổ 30s, đồ thị PPG, Poincaré, HRV).
- **Đo tức thời (Spot-check) & Cảnh báo té ngã SOS:** Đo nhanh BPM/SpO₂ theo thời gian thực (`CMD:START_MEASURE`) và tiếp nhận đếm ngược/xác nhận SOS 15 giây khi thiết bị phát hiện té ngã 3 giai đoạn.
- **Trung tâm Luyện tập (Workout & Steps):** Danh mục 18 bài tập cốt lõi đồng bộ Core Service, theo dõi lộ trình GPS trên bản đồ **MapLibre**, đếm bước chân & sải chân động, hiển thị **5 vùng nhịp tim (Heart Rate Zones Z1–Z5)** thời gian thực kèm cảnh báo rung khi vào Zone 5 (≥90% HR_max) và biểu đồ phân bố vùng nhịp tim sau buổi tập.
- **Ăn uống & Dinh dưỡng tim mạch:** Tra cứu 629 thực phẩm tham chiếu kèm ảnh và đánh giá màu theo đơn ăn uống của bác sĩ; **Ước tính calo & natri bữa ăn bằng AI**; **Nhật ký ăn uống hôm nay** lưu trên MMKV theo dõi giới hạn 2.000 mg Natri của AHA.
- **Tư vấn bác sĩ, Ví lượt & Trợ lý AI Cara:** Đăng ký tư vấn, nhắn tin thời gian thực WebSocket/STOMP, quản lý ví lượt & thanh toán PayOS, trò chuyện với trợ lý Cara (song ngữ **VI/EN**).

### Công nghệ
- **Framework:** Expo SDK 57, React Native 0.86, React 19, TypeScript
- **Routing & UI:** Expo Router, Gluestack UI v5, NativeWind v5 (Tailwind CSS v4)
- **State & Storage:** Zustand, TanStack Query, Expo SecureStore, MMKV (`react-native-mmkv`)
- **Hardware & Maps:** `react-native-ble-manager`, `@maplibre/maplibre-react-native`, `expo-location`, `expo-sensors`, `@notifee/react-native`
- **Localization:** i18next (`src/i18n/locales/{vi,en}`)

### Cấu trúc dự án chính
- `src/app/`: Màn hình theo Expo Router (`(public)`, `(tabs)`, `workout/`, `nutrition/`, `consultation/`, `afib/`).
- `src/components/`: UI nền tảng (`ui/`) và component nghiệp vụ (`features/workout/`, `features/nutrition/`, `features/afib/`).
- `src/services/`: Dịch vụ BLE (`ble-management/`), tập luyện & vùng nhịp tim (`workout/`), dinh dưỡng & nhật ký ăn uống (`nutrition/`), xác thực, tư vấn và API clients.
- `src/types/`, `src/utils/`, `src/i18n/`: Kiểu TypeScript, Axios client, tiện ích BLE/polyline và bộ dịch VI/EN.

### Cài đặt và Kiểm tra
```bash
npm install
npm run start       # Khởi động Metro bundler
npm run typecheck   # Kiểm tra TypeScript (tsc --noEmit)
npm run lint        # Kiểm tra Expo ESLint
npm run knip        # Kiểm tra mã thừa / import không dùng
```

---

## English

**HealthSense Frontend Mobile** is the personal health and fitness mobile app for the HealthSense ecosystem, built with **React Native 0.86**, **Expo SDK 57**, **Expo Router**, **Gluestack UI v5**, and **NativeWind v5**. It connects via BLE to the **HealthSense wearable (Seeed Studio XIAO nRF52840 Sense, advertised as `HuyWatch_XXXX`)**.

### Key Features
- **BLE Connectivity & 72s AFib Screening:** Automatic discovery/reconnection, 72-second 100 Hz PPG recording (aligned with firmware 75s Phase 1), 10-minute post-workout cardiac cooldown guard, S3/MinIO presigned CSV upload, and V6C Stacking + Global Rule V2 visualization (PPG waveform, Poincaré plot, 5-window timeline, HRV).
- **Spot-Check & Fall-Detection SOS:** Live BPM/SpO₂ monitoring (`CMD:START_MEASURE`) and 15-second SOS countdown/cancellation sync.
- **Workout Hub & Heart Rate Zones:** 18 core exercises synchronized with Core Service, **MapLibre** GPS route tracking, dynamic step/cadence tracking, real-time **5-Zone Heart Rate Bar (Z1–Z5)** with throttled haptic alert in Zone 5 (≥90% HR_max), and post-workout zone distribution breakdown.
- **Cardiovascular Nutrition:** 629 reference foods with doctor diet-prescription color scoring, **AI Meal Calorie & Sodium Estimator**, and MMKV-persisted **Today's Food Log** tracking the 2,000 mg AHA sodium limit.
- **Teleconsultation, Credits & Cara AI:** Real-time STOMP doctor chat, PayOS credit wallet, and bilingual (**VI/EN**) Cara AI assistant.

### Setup & Quality Checks
```bash
npm install
npm run start
npm run typecheck
npm run lint
npm run knip
```
