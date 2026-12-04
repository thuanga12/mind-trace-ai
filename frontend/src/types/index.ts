export type UserRole = "USER" | "PROFESSIONAL" | "MODERATOR" | "ADMIN";

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  avatarUrl?: string | null;
  isVerified?: boolean;
  isVip?: boolean;
  vipStatus?: string;
  vipExpiresAt?: string | null;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string | null;
  birth_date?: string | null;
  address?: string | null;
  role: UserRole;
  is_verified: boolean;
  is_vip: boolean;
  vip_status: string;
  vip_expires_at?: string | null;
  created_at?: string;
}

export interface VipStatus {
  plan: "FREE" | "VIP";
  status: "inactive" | "active" | "expired" | "cancelled";
  is_vip: boolean;
  is_expired: boolean;
  days_remaining: number;
  started_at?: string | null;
  expires_at?: string | null;
  vip_expires_at?: string | null;
  plan_code: string;
  plan_name: string;
  plan_price: number;
  plan_currency: string;
  plan_duration_days: number;
  is_demo_price: boolean;
  payment_provider: string;
  payment_simulation_enabled: boolean;
  benefits: string[];
}

export interface VipOrder {
  id: string;
  order_code: string;
  plan_code: string;
  plan_name: string;
  amount: number;
  currency: string;
  duration_days: number;
  status: string;
  payment_mode: string;
  is_demo_price: boolean;
  created_at: string;
  paid_at?: string | null;
}

export interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

export interface EmotionCheckin {
  id: string;
  userId: string;
  moodScore: number; // 1-5
  moodLabel: "rất tệ" | "buồn" | "bình thường" | "tốt" | "tuyệt vời";
  energyLevel: number; // 1-5
  note?: string;
  tags?: string[];
  createdAt: string;
}

export interface EmotionItem {
  name: string;
  confidence: number;
}

export interface AIEmotionAnalysis {
  id?: string;
  sentiment: "positive" | "negative" | "neutral" | "mixed";
  emotions: EmotionItem[];
  topics: string[];
  stress_signals: string[];
  summary: string;
  supportive_response: string;
  disclaimer: string;
  is_mock?: boolean;
  createdAt?: string;
}

export interface QuestionOption {
  value: number;
  label: string;
}

export interface QuestionnaireQuestion {
  id: string;
  order: number;
  text: string;
  subText?: string;
}

export interface Questionnaire {
  id: string;
  code: "PHQ-4" | "PHQ-9" | "GAD-7" | "DASS21-STRESS" | "PSS-10";
  title: string;
  description: string;
  disclaimer: string;
  estimatedMinutes: number;
  questionsCount: number;
  options: QuestionOption[];
  questions: QuestionnaireQuestion[];
}

export interface ScreeningResult {
  id: string;
  questionnaireCode: string;
  questionnaireTitle: string;
  score: number | null;
  maxScore: number;
  severityLevel: "minimal" | "normal" | "mild" | "moderate" | "moderately_severe" | "severe" | "extremely_severe" | null;
  severityLabelVi: string;
  interpretationVi: string;
  recommendationsVi: string[];
  isCrisisSignal: boolean;
  isMock?: boolean;
  is_mock?: boolean;
  questionnaireVersion?: string;
  scoringVersion?: string;
  completionStatus?: "completed" | "incomplete";
  recallPeriod?: string;
  isDraftInstrument?: boolean;
  rawScore?: number;
  convertedScore?: number;
  phq2Score?: number;
  gad2Score?: number;
  phq4Score?: number;
  recommendPhq9?: boolean;
  recommendGad7?: boolean;
  createdAt: string;
}

export interface JournalEntry {
  id: string;
  title: string;
  content: string;
  moodScore: number;
  moodTag: string;
  tags: string[];
  isPrivate: boolean;
  aiAnalysis?: AIEmotionAnalysis;
  createdAt: string;
  updatedAt: string;
}

export interface CommunityComment {
  id: string;
  authorName: string;
  authorAvatar?: string;
  isAuthorAnonymous: boolean;
  content: string;
  createdAt: string;
  likesCount: number;
}

export interface CommunityImage {
  public_id: string;
  url: string;
  width?: number | null;
  height?: number | null;
  format?: string | null;
  bytes?: number | null;
  delivery_type?: string;
}

export interface CommunityPost {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  isAnonymous: boolean;
  title: string;
  content: string;
  tags: string[];
  images?: CommunityImage[];
  status?: "PENDING" | "APPROVED" | "REJECTED";
  rejectionReason?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  likesCount: number;
  commentsCount: number;
  isLikedByUser?: boolean;
  createdAt: string;
  comments?: CommunityComment[];
}

export type ProviderType = "TAROT_READER" | "NUMEROLOGY_READER" | "BOTH";

export interface Professional {
  id: string;
  fullName: string;
  title: string;
  providerType?: ProviderType;
  avatarUrl: string;
  specializations: string[];
  experienceYears: number;
  rating: number;
  reviewsCount: number;
  hourlyRate: string;
  sessionDurationMinutes?: number;
  isVerified: boolean;
  moderationStatus?: "pending" | "approved" | "rejected" | "hidden";
  isDemonstrationData: boolean;
  bio: string;
  credentials: string[];
  availableSlots: string[];
}

export interface Appointment {
  id: string;
  professionalId: string;
  professionalName: string;
  professionalTitle?: string;
  scheduledTime: string;
  format: "online_video" | "voice_call" | "chat";
  serviceCategory?: "TAROT_NUMEROLOGY" | "LEGACY_CONSULTATION";
  serviceType?: "TAROT" | "NUMEROLOGY" | "BOTH" | "LEGACY_MENTAL_HEALTH";
  status: "pending" | "confirmed" | "completed" | "cancelled" | "rejected";
  notes?: string;
  isDemonstrationData?: boolean;
  is_demonstration_data?: boolean;
  createdAt: string;
}

export interface TarotCard {
  id: number;
  nameEn: string;
  nameVi: string;
  arcana: "Major" | "Minor";
  suit?: "Wands" | "Cups" | "Swords" | "Pentacles";
  number: number;
  keywords: string[];
  meaningUpright: string;
  reflectionPrompt: string;
  element: string;
  imageUrl: string;
}

export interface TarotReading {
  id: string;
  readingType: "daily" | "single" | "three";
  userQuestion?: string;
  cards: {
    card: TarotCard;
    position: "general" | "past" | "present" | "future";
    isReversed?: boolean;
  }[];
  reflectionGuidance: string;
  disclaimer: string;
  createdAt: string;
}

export interface NumerologyResult {
  id?: string;
  birthDate: string;
  fullName?: string;
  lifePathNumber: number;
  attitudeNumber?: number;
  soulUrgeNumber?: number;
  calculationSteps?: string[];
  calculation_steps?: string[];
  lifePathMeaningVi: string;
  strengthsVi: string[];
  growthAreasVi: string[];
  reflectionQuestionsVi: string[];
  disclaimer: string;
  createdAt?: string;
}

export interface DashboardOverview {
  weeklyMoodAverage: number;
  checkinsCount: number;
  activeScreeningsCount: number;
  lastScreening?: ScreeningResult;
  recentJournalCount: number;
  moodTrends: {
    day: string;
    mood: number;
    stress: number;
  }[];
  emotionDistribution: {
    name: string;
    value: number;
    color: string;
  }[];
}

export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  notification_type: "reminder" | "appointment" | "positive_quote" | "system" | "community" | "info" | string;
  link?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface NotificationListResponse {
  items: AppNotification[];
  unread_count: number;
  total: number;
}


