export type UserRole = "USER" | "PROFESSIONAL" | "MODERATOR" | "ADMIN";

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  avatarUrl?: string;
  isVerified?: boolean;
  createdAt: string;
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
  code: "PHQ-9" | "GAD-7" | "PSS-10";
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
  score: number;
  maxScore: number;
  severityLevel: "minimal" | "mild" | "moderate" | "moderately_severe" | "severe";
  severityLabelVi: string;
  interpretationVi: string;
  recommendationsVi: string[];
  isCrisisSignal: boolean;
  isMock?: boolean;
  is_mock?: boolean;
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

export interface CommunityPost {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  isAnonymous: boolean;
  title: string;
  content: string;
  tags: string[];
  likesCount: number;
  commentsCount: number;
  isLikedByUser?: boolean;
  createdAt: string;
  comments?: CommunityComment[];
}

export interface Professional {
  id: string;
  fullName: string;
  title: string;
  avatarUrl: string;
  specializations: string[];
  experienceYears: number;
  rating: number;
  reviewsCount: number;
  hourlyRate: string;
  isVerified: boolean;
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
  status: "pending" | "confirmed" | "completed" | "cancelled";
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

