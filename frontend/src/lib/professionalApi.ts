import { fetchWithAuth } from "@/lib/api";

export type ProviderType = "TAROT_READER" | "NUMEROLOGY_READER" | "BOTH";
export type ProviderModerationStatus = "pending" | "approved" | "rejected" | "hidden";

export interface ProfessionalInfoSummary {
  id: string;
  full_name?: string | null;
  title?: string | null;
  provider_type?: ProviderType;
  session_duration_minutes?: number;
  avatar_url?: string | null;
  hourly_rate?: string | null;
  moderation_status?: ProviderModerationStatus;
}

export interface ProfessionalStats {
  is_verified: boolean;
  moderation_status?: ProviderModerationStatus;
  is_hidden?: boolean;
  provider_type?: ProviderType;
  total_appointments: number;
  today_appointments: number;
  upcoming_appointments: number;
  completed_appointments: number;
  cancelled_appointments: number;
  unique_clients_count: number;
  available_slots_count?: number;
  total_slots_count?: number;
  unread_messages_count?: number;
  professional_info: ProfessionalInfoSummary;
}

export interface ProfessionalProfile {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  title: string;
  provider_type?: ProviderType;
  avatar_url?: string | null;
  bio: string;
  specializations: string[];
  experience_years: number;
  rating: number;
  reviews_count: number;
  hourly_rate: string;
  session_duration_minutes?: number;
  consultation_formats: string[];
  credentials: string[];
  is_verified: boolean;
  moderation_status?: ProviderModerationStatus;
  moderation_reason?: string | null;
  is_hidden?: boolean;
  is_demonstration_data: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface ProfessionalProfileUpdate {
  full_name?: string;
  title?: string;
  provider_type?: ProviderType;
  avatar_url?: string;
  bio?: string;
  specializations?: string[];
  experience_years?: number;
  hourly_rate?: string;
  session_duration_minutes?: number;
  consultation_formats?: string[];
}

export interface ProfessionalProfileUpdateResponse {
  message: string;
  updated_fields: string[];
}

export interface ScheduleData {
  available_slots: string[];
  days_off: string[];
}

export interface ScheduleSlotMutationResponse {
  message: string;
  available_slots: string[];
}

export interface DaysOffMutationResponse {
  message: string;
  days_off: string[];
}

export type AppointmentStatus = "pending" | "confirmed" | "rejected" | "completed" | "cancelled";
export type UpdatableAppointmentStatus = "confirmed" | "rejected" | "completed" | "cancelled";

export interface ProfessionalAppointment {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  professional_id: string;
  scheduled_time: string;
  format: string;
  service_category?: "TAROT_NUMEROLOGY" | "LEGACY_CONSULTATION";
  service_type?: "TAROT" | "NUMEROLOGY" | "BOTH" | "LEGACY_MENTAL_HEALTH";
  status: AppointmentStatus;
  notes?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface AppointmentStatusUpdateResponse {
  message: string;
  appointment_id: string;
  status: UpdatableAppointmentStatus;
}

export interface ClientItem {
  client_id: string;
  client_name: string;
  client_email: string;
  total_appointments: number;
  completed_appointments: number;
  last_appointment_time?: string | null;
  latest_status?: string | null;
  notes_count: number;
}

export interface ConsultationNote {
  id: string;
  professional_id: string;
  client_id: string;
  appointment_id?: string | null;
  title: string;
  content: string;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface ConsultationNoteCreatePayload {
  title: string;
  content: string;
  appointment_id?: string;
  tags?: string[];
}

interface ApiErrorBody {
  detail?: string;
}

async function parseResponse<T>(res: Response, fallbackError: string): Promise<T> {
  if (!res.ok) {
    let message = fallbackError;
    try {
      const body = (await res.json()) as ApiErrorBody;
      if (typeof body?.detail === "string" && body.detail.trim()) {
        message = body.detail;
      }
    } catch {
      // Keep fallback error message if response body is not JSON
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export const professionalApi = {
  async getStats(): Promise<ProfessionalStats> {
    const res = await fetchWithAuth("/api/v1/professional/dashboard/stats");
    return parseResponse<ProfessionalStats>(res, "Không thể tải thống kê chuyên gia.");
  },

  async getProfile(): Promise<ProfessionalProfile> {
    const res = await fetchWithAuth("/api/v1/professional/profile");
    return parseResponse<ProfessionalProfile>(res, "Không thể tải hồ sơ chuyên môn.");
  },

  async updateProfile(data: ProfessionalProfileUpdate): Promise<ProfessionalProfileUpdateResponse> {
    const res = await fetchWithAuth("/api/v1/professional/profile", {
      method: "PUT",
      body: JSON.stringify(data),
    });
    return parseResponse<ProfessionalProfileUpdateResponse>(res, "Không thể cập nhật hồ sơ chuyên môn.");
  },

  async getSchedule(): Promise<ScheduleData> {
    const res = await fetchWithAuth("/api/v1/professional/schedule");
    return parseResponse<ScheduleData>(res, "Không thể tải lịch làm việc.");
  },

  async addSlot(slot: string): Promise<ScheduleSlotMutationResponse> {
    const res = await fetchWithAuth("/api/v1/professional/schedule/slots", {
      method: "POST",
      body: JSON.stringify({ slot }),
    });
    return parseResponse<ScheduleSlotMutationResponse>(res, "Không thể thêm khung giờ làm việc.");
  },

  async deleteSlot(slot: string): Promise<ScheduleSlotMutationResponse> {
    const res = await fetchWithAuth("/api/v1/professional/schedule/slots", {
      method: "DELETE",
      body: JSON.stringify({ slot }),
    });
    return parseResponse<ScheduleSlotMutationResponse>(res, "Không thể xóa khung giờ làm việc.");
  },

  async updateDaysOff(daysOff: string[]): Promise<DaysOffMutationResponse> {
    const res = await fetchWithAuth("/api/v1/professional/schedule/days-off", {
      method: "PUT",
      body: JSON.stringify({ days_off: daysOff }),
    });
    return parseResponse<DaysOffMutationResponse>(res, "Không thể cập nhật ngày nghỉ.");
  },

  async getAppointments(status?: string): Promise<ProfessionalAppointment[]> {
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    const res = await fetchWithAuth(`/api/v1/professional/appointments${query}`);
    return parseResponse<ProfessionalAppointment[]>(res, "Không thể tải danh sách lịch hẹn.");
  },

  async updateAppointmentStatus(
    id: string,
    status: UpdatableAppointmentStatus,
    reason?: string
  ): Promise<AppointmentStatusUpdateResponse> {
    const res = await fetchWithAuth(`/api/v1/professional/appointments/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, reason: reason || undefined }),
    });
    return parseResponse<AppointmentStatusUpdateResponse>(res, "Không thể cập nhật trạng thái lịch hẹn.");
  },

  async getClients(): Promise<ClientItem[]> {
    const res = await fetchWithAuth("/api/v1/professional/clients");
    return parseResponse<ClientItem[]>(res, "Không thể tải danh sách khách hàng.");
  },

  async getClientNotes(clientId: string): Promise<ConsultationNote[]> {
    const res = await fetchWithAuth(`/api/v1/professional/clients/${clientId}/notes`);
    return parseResponse<ConsultationNote[]>(res, "Không thể tải ghi chú phiên tư vấn.");
  },

  async createClientNote(
    clientId: string,
    data: ConsultationNoteCreatePayload
  ): Promise<ConsultationNote> {
    const res = await fetchWithAuth(`/api/v1/professional/clients/${clientId}/notes`, {
      method: "POST",
      body: JSON.stringify({
        client_id: clientId,
        title: data.title,
        content: data.content,
        appointment_id: data.appointment_id,
        tags: data.tags ?? [],
      }),
    });
    return parseResponse<ConsultationNote>(res, "Không thể lưu ghi chú phiên tư vấn.");
  },

  async deleteClientNote(noteId: string): Promise<{ message: string }> {
    const res = await fetchWithAuth(`/api/v1/professional/clients/notes/${noteId}`, {
      method: "DELETE",
    });
    return parseResponse<{ message: string }>(res, "Không thể xóa ghi chú.");
  },
};
