import { fetchWithAuth } from "@/lib/api";

export interface AdminStats {
  total_users: number;
  new_users_today: number;
  new_users_this_week: number;
  completed_screenings: number;
  total_appointments: number;
  pending_reports: number;
  active_vip_users: number;
  total_community_posts: number;
}

export interface AdminUser {
  id: string;
  email: string;
  full_name: string;
  role: "USER" | "PROFESSIONAL" | "MODERATOR" | "ADMIN";
  is_active: boolean;
  is_verified: boolean;
  is_vip: boolean;
  vip_status: string;
  vip_expires_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface AdminUserListResponse {
  items: AdminUser[];
  total: number;
  page: number;
  limit: number;
}

export interface AdminReport {
  id: string;
  post_id: string;
  reporter_id: string;
  reporter_email?: string | null;
  reason: string;
  status: "pending" | "reviewed" | "dismissed" | "hidden";
  notes?: string | null;
  created_at: string;
  post_title?: string | null;
  post_content?: string | null;
  post_author_name?: string | null;
  post_is_hidden?: boolean;
}

export interface AdminAuditLog {
  id: string;
  admin_id: string;
  admin_email: string;
  action: string;
  target_type: string;
  target_id: string;
  reason?: string | null;
  metadata?: Record<string, any> | null;
  ip_address?: string | null;
  created_at: string;
}

export interface AdminModerationImage {
  public_id: string;
  url: string;
  width?: number | null;
  height?: number | null;
  format?: string | null;
  bytes?: number | null;
  delivery_type?: string;
}

export interface AdminModerationPost {
  id: string;
  title: string;
  content: string;
  author_id: string;
  author_name: string;
  is_anonymous: boolean;
  tags: string[];
  images: AdminModerationImage[];
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejection_reason?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  likes_count: number;
  comments_count: number;
  reports_count: number;
  is_hidden: boolean;
  created_at?: string | null;
}

export interface AdminConversationMeta {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  professional_id: string;
  professional_name: string;
  professional_title: string;
  professional_is_verified: boolean;
  appointments_count: number;
  latest_appointment_status: string;
  appointment_statuses: string[];
  message_count: number;
  last_message_at?: string | null;
  created_at?: string | null;
}

export interface EmergencyChatMessage {
  id: string;
  sender_role: string;
  sender_name: string;
  content: string;
  created_at?: string | null;
}

export interface AdminProfessional {
  id: string;
  user_id?: string | null;
  full_name: string;
  title?: string | null;
  provider_type?: "TAROT_READER" | "NUMEROLOGY_READER" | "BOTH";
  specialty?: string | null;
  specializations?: string[];
  bio?: string;
  hospital?: string | null;
  consultation_fee?: string | number | null;
  hourly_rate?: string | null;
  session_duration_minutes?: number;
  experience_years?: number | null;
  rating?: number | null;
  is_verified: boolean;
  moderation_status?: "pending" | "approved" | "rejected" | "hidden";
  moderation_reason?: string | null;
  is_hidden?: boolean;
  is_demonstration_data?: boolean;
}

export interface AdminProviderSchedule {
  id: string;
  full_name: string;
  title: string;
  provider_type: string;
  moderation_status: string;
  is_verified: boolean;
  is_hidden: boolean;
  session_duration_minutes: number;
  available_slots: string[];
  booked_slots: string[];
  free_slots: string[];
  days_off: string[];
  total_appointments: number;
}

export interface AdminProviderReport {
  id: string;
  provider_id: string;
  provider_name: string;
  provider_type: string;
  provider_moderation_status: string;
  reporter_user_id?: string | null;
  reason_code: string;
  description: string;
  status: "pending" | "reviewed" | "action_taken" | "dismissed";
  admin_note?: string | null;
  resolved_by?: string | null;
  resolved_at?: string | null;
  created_at?: string | null;
}

export interface AdminAIConversationMeta {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  title: string;
  message_count: number;
  has_crisis_signal: boolean;
  crisis_count: number;
  created_at?: string;
  updated_at?: string;
}

export interface EmergencyAIChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  is_crisis_signal: boolean;
  created_at: string;
}

export const adminApi = {
  async getDashboardStats(): Promise<AdminStats> {
    const res = await fetchWithAuth("/api/v1/admin/dashboard/stats");
    if (!res.ok) throw new Error("Không thể tải thống kê bảng điều khiển.");
    return res.json();
  },

  async getUsers(params: {
    search?: string;
    role?: string;
    status?: string;
    is_vip?: boolean;
    page?: number;
    limit?: number;
  }): Promise<AdminUserListResponse> {
    const sp = new URLSearchParams();
    if (params.search) sp.set("search", params.search);
    if (params.role) sp.set("role", params.role);
    if (params.status) sp.set("status", params.status);
    if (params.is_vip !== undefined) sp.set("is_vip", String(params.is_vip));
    if (params.page) sp.set("page", String(params.page));
    if (params.limit) sp.set("limit", String(params.limit));

    const res = await fetchWithAuth(`/api/v1/admin/users?${sp.toString()}`);
    if (!res.ok) throw new Error("Không thể tải danh sách người dùng.");
    return res.json();
  },

  async getUserDetails(userId: string): Promise<any> {
    const res = await fetchWithAuth(`/api/v1/admin/users/${userId}`);
    if (!res.ok) throw new Error("Không thể tải chi tiết người dùng.");
    return res.json();
  },

  async updateUserStatus(userId: string, isActive: boolean, reason: string): Promise<any> {
    const res = await fetchWithAuth(`/api/v1/admin/users/${userId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: isActive, reason }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Không thể cập nhật trạng thái người dùng.");
    }
    return res.json();
  },

  async updateUserRole(userId: string, role: string, reason: string): Promise<any> {
    const res = await fetchWithAuth(`/api/v1/admin/users/${userId}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role, reason }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Không thể cập nhật vai trò người dùng.");
    }
    return res.json();
  },

  async getReports(status?: string, skip = 0, limit = 50): Promise<AdminReport[]> {
    const sp = new URLSearchParams({ skip: String(skip), limit: String(limit) });
    if (status) sp.set("status", status);
    const res = await fetchWithAuth(`/api/v1/admin/moderation/reports?${sp.toString()}`);
    if (!res.ok) throw new Error("Không thể tải danh sách báo cáo.");
    return res.json();
  },

  async handleReportAction(reportId: string, action: "hide_post" | "unhide_post" | "dismiss", reason: string): Promise<any> {
    const res = await fetchWithAuth(`/api/v1/admin/moderation/reports/${reportId}/action`, {
      method: "POST",
      body: JSON.stringify({ action, reason }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Không thể thực hiện hành động kiểm duyệt.");
    }
    return res.json();
  },

  async getCommunityPosts(
    is_hidden?: boolean,
    search?: string,
    status?: string
  ): Promise<{ items: AdminModerationPost[]; total: number }> {
    const sp = new URLSearchParams();
    if (is_hidden !== undefined) sp.set("is_hidden", String(is_hidden));
    if (search) sp.set("search", search);
    if (status && status !== "ALL") sp.set("status", status);
    const res = await fetchWithAuth(`/api/v1/admin/moderation/posts?${sp.toString()}`);
    if (!res.ok) throw new Error("Không thể tải danh sách bài viết.");
    return res.json();
  },

  async reviewCommunityPost(
    postId: string,
    action: "APPROVE" | "REJECT",
    reason?: string
  ): Promise<{ message: string; post_id: string; status: string; reviewed_by: string; reviewed_at: string }> {
    const res = await fetchWithAuth(`/api/v1/admin/moderation/posts/${postId}/review`, {
      method: "PATCH",
      body: JSON.stringify({ action, reason: reason || undefined }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Không thể cập nhật trạng thái duyệt bài viết.");
    }
    return res.json();
  },

  async togglePostVisibility(postId: string, action: "hide_post" | "unhide_post", reason: string): Promise<any> {
    const res = await fetchWithAuth(`/api/v1/admin/moderation/posts/${postId}/visibility`, {
      method: "PATCH",
      body: JSON.stringify({ action, reason }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Không thể thay đổi trạng thái bài viết.");
    }
    return res.json();
  },

  async getAuditLogs(action?: string, adminEmail?: string, skip = 0, limit = 50): Promise<AdminAuditLog[]> {
    const sp = new URLSearchParams({ skip: String(skip), limit: String(limit) });
    if (action) sp.set("action", action);
    if (adminEmail) sp.set("admin_email", adminEmail);
    const res = await fetchWithAuth(`/api/v1/admin/audit-logs?${sp.toString()}`);
    if (!res.ok) throw new Error("Không thể tải nhật ký kiểm toán.");
    return res.json();
  },

  async getProfessionals(): Promise<AdminProfessional[]> {
    const res = await fetchWithAuth("/api/v1/admin/professionals");
    if (!res.ok) throw new Error("Không thể tải danh sách chuyên gia.");
    return res.json();
  },

  async verifyProfessional(
    proId: string,
    isVerified: boolean,
    reason = "Admin xét duyệt hồ sơ người cung cấp dịch vụ"
  ): Promise<{ message: string; is_verified: boolean }> {
    const sp = new URLSearchParams({
      is_verified: String(isVerified),
      reason,
    });
    const res = await fetchWithAuth(`/api/v1/admin/professionals/${encodeURIComponent(proId)}/verify?${sp.toString()}`, {
      method: "PATCH",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Không thể cập nhật trạng thái duyệt hồ sơ.");
    }
    return res.json();
  },

  async moderateProfessional(
    proId: string,
    payload: {
      moderation_status: "pending" | "approved" | "rejected" | "hidden";
      reason?: string;
      provider_type?: "TAROT_READER" | "NUMEROLOGY_READER" | "BOTH";
    }
  ): Promise<{
    message: string;
    id: string;
    moderation_status: string;
    is_verified: boolean;
    is_hidden: boolean;
    provider_type: string;
  }> {
    const res = await fetchWithAuth(`/api/v1/admin/professionals/${encodeURIComponent(proId)}/moderation`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Không thể cập nhật trạng thái kiểm duyệt hồ sơ.");
    }
    return res.json();
  },

  async getProviderReports(status?: string): Promise<{ items: AdminProviderReport[]; total: number }> {
    const sp = new URLSearchParams();
    if (status && status !== "all") sp.set("status", status);
    const res = await fetchWithAuth(`/api/v1/admin/provider-reports?${sp.toString()}`);
    if (!res.ok) throw new Error("Không thể tải danh sách báo cáo vi phạm.");
    return res.json();
  },

  async resolveProviderReport(
    reportId: string,
    payload: {
      status: "reviewed" | "action_taken" | "dismissed";
      admin_note?: string;
      hide_provider?: boolean;
    }
  ): Promise<{ message: string; report_id: string; status: string; provider_hidden: boolean }> {
    const res = await fetchWithAuth(`/api/v1/admin/provider-reports/${encodeURIComponent(reportId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Không thể xử lý báo cáo vi phạm.");
    }
    return res.json();
  },

  async getAppointments(
    status?: string,
    professionalId?: string,
    serviceCategory?: string
  ): Promise<{ items: any[]; total: number }> {
    const sp = new URLSearchParams();
    if (status && status !== "ALL") sp.set("status", status);
    if (professionalId && professionalId !== "ALL") sp.set("professional_id", professionalId);
    if (serviceCategory && serviceCategory !== "ALL") sp.set("service_category", serviceCategory);
    const res = await fetchWithAuth(`/api/v1/admin/appointments?${sp.toString()}`);
    if (!res.ok) throw new Error("Không thể tải danh sách lịch hẹn.");
    return res.json();
  },

  async updateAppointmentStatus(
    appointmentId: string,
    status: "confirmed" | "completed" | "cancelled" | "rejected",
    reason?: string
  ): Promise<{ message: string; appointment_id: string; status: string }> {
    const res = await fetchWithAuth(`/api/v1/admin/appointments/${encodeURIComponent(appointmentId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, reason }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Không thể cập nhật trạng thái lịch hẹn.");
    }
    return res.json();
  },

  async getProviderSchedules(): Promise<AdminProviderSchedule[]> {
    const res = await fetchWithAuth("/api/v1/admin/professionals/schedules");
    if (!res.ok) throw new Error("Không thể tải lịch làm việc của các Reader.");
    return res.json();
  },

  async addProviderSlot(proId: string, slot: string): Promise<{ message: string; available_slots: string[] }> {
    const res = await fetchWithAuth(`/api/v1/admin/professionals/${encodeURIComponent(proId)}/slots`, {
      method: "POST",
      body: JSON.stringify({ slot }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Không thể thêm khung giờ.");
    }
    return res.json();
  },

  async deleteProviderSlot(proId: string, slot: string): Promise<{ message: string; available_slots: string[] }> {
    const res = await fetchWithAuth(`/api/v1/admin/professionals/${encodeURIComponent(proId)}/slots`, {
      method: "DELETE",
      body: JSON.stringify({ slot }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Không thể xóa khung giờ.");
    }
    return res.json();
  },

  async getScreeningSummary(): Promise<any> {
    const res = await fetchWithAuth("/api/v1/admin/screening/summary");
    if (!res.ok) throw new Error("Không thể tải tóm tắt sàng lọc.");
    return res.json();
  },

  async getAiStats(): Promise<any> {
    const res = await fetchWithAuth("/api/v1/admin/ai/stats");
    if (!res.ok) throw new Error("Không thể tải thống kê AI.");
    return res.json();
  },

  async getAiConversations(params?: {
    search?: string;
    crisis_only?: boolean;
    skip?: number;
    limit?: number;
  }): Promise<{ items: AdminAIConversationMeta[]; total: number }> {
    const sp = new URLSearchParams();
    if (params?.search) sp.set("search", params.search);
    if (params?.crisis_only) sp.set("crisis_only", "true");
    if (params?.skip !== undefined) sp.set("skip", String(params.skip));
    if (params?.limit !== undefined) sp.set("limit", String(params.limit));
    const res = await fetchWithAuth(`/api/v1/admin/ai/conversations?${sp.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Không thể tải danh sách hội thoại AI.");
    }
    return res.json();
  },

  async requestEmergencyAiConversationAccess(
    conversationId: string,
    payload: {
      reason: string;
      legal_basis: "SAFETY_INCIDENT" | "USER_COMPLAINT" | "LEGAL_REQUEST";
      consent_confirmed: boolean;
      limit?: number;
    }
  ): Promise<{
    conversation_id: string;
    legal_basis: string;
    audit_logged: boolean;
    messages_limit: number;
    messages: EmergencyAIChatMessage[];
  }> {
    const res = await fetchWithAuth(`/api/v1/admin/ai/conversations/${conversationId}/emergency-access`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Không thể mở truy cập khẩn cấp cho hội thoại AI này.");
    }
    return res.json();
  },

  async getVipOrders(status?: string): Promise<{ items: any[]; total: number }> {
    const sp = new URLSearchParams();
    if (status) sp.set("status", status);
    const res = await fetchWithAuth(`/api/v1/admin/vip/orders?${sp.toString()}`);
    if (!res.ok) throw new Error("Không thể tải danh sách đơn hàng VIP.");
    return res.json();
  },

  async broadcastNotification(data: {
    title: string;
    message: string;
    notification_type?: string;
    link?: string;
    target_user_id?: string;
  }): Promise<any> {
    const sp = new URLSearchParams({
      title: data.title,
      message: data.message,
      notification_type: data.notification_type || "system",
    });
    if (data.link) sp.set("link", data.link);
    if (data.target_user_id) sp.set("target_user_id", data.target_user_id);

    const res = await fetchWithAuth(`/api/v1/admin/notifications/broadcast?${sp.toString()}`, {
      method: "POST",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Không thể phát thông báo.");
    }
    return res.json();
  },

  async getConversations(params?: {
    search?: string;
    status?: string;
    skip?: number;
    limit?: number;
  }): Promise<{ items: AdminConversationMeta[]; total: number }> {
    const sp = new URLSearchParams();
    if (params?.search) sp.set("search", params.search);
    if (params?.status && params.status !== "ALL") sp.set("status", params.status);
    if (params?.skip !== undefined) sp.set("skip", String(params.skip));
    if (params?.limit !== undefined) sp.set("limit", String(params.limit));
    const res = await fetchWithAuth(`/api/v1/admin/conversations?${sp.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Không thể tải danh sách cuộc hội thoại.");
    }
    return res.json();
  },

  async requestEmergencyConversationAccess(
    conversationId: string,
    payload: {
      reason: string;
      legal_basis: "SAFETY_INCIDENT" | "USER_COMPLAINT" | "LEGAL_REQUEST";
      consent_confirmed: boolean;
      limit?: number;
    }
  ): Promise<{
    conversation_id: string;
    legal_basis: string;
    audit_logged: boolean;
    messages_limit: number;
    messages: EmergencyChatMessage[];
  }> {
    const res = await fetchWithAuth(`/api/v1/admin/conversations/${conversationId}/emergency-access`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Không thể mở truy cập khẩn cấp cho hội thoại này.");
    }
    return res.json();
  },
};
