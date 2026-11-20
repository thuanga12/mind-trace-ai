import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateVi(dateStr: string | Date): string {
  try {
    const d = new Date(dateStr);
    return new Intl.DateTimeFormat("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  } catch {
    return String(dateStr);
  }
}

export function formatDateOnlyVi(dateStr: string | Date): string {
  try {
    const d = new Date(dateStr);
    return new Intl.DateTimeFormat("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(d);
  } catch {
    return String(dateStr);
  }
}

export const CRISIS_HOTLINE_VI = {
  name: "Đường dây nóng hỗ trợ tâm lý Ngày Mai",
  phone: "1900 599 930",
  emergencyPhone: "115",
  organization: "Viện Sức khỏe Tâm thần & Cấp cứu Y tế",
  available: "24/7 Miễn phí & Bảo mật",
};

