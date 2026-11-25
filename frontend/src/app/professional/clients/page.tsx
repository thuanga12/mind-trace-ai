"use client";

import React, { useState, useEffect } from "react";
import {
  Users,
  Lock,
  Plus,
  Trash2,
  FileText,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  professionalApi,
  ClientItem,
  ConsultationNote,
  getErrorMessage,
} from "@/lib/professionalApi";

export default function ProfessionalClientsPage() {
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  // Notes Modal State
  const [selectedClient, setSelectedClient] = useState<ClientItem | null>(null);
  const [notes, setNotes] = useState<ConsultationNote[]>([]);
  const [isLoadingNotes, setIsLoadingNotes] = useState(false);
  const [newNoteTitle, setNewNoteTitle] = useState("");
  const [newNoteContent, setNewNoteContent] = useState("");
  const [isAddingNote, setIsAddingNote] = useState(false);
  const [noteFeedback, setNoteFeedback] = useState("");

  useEffect(() => {
    const loadClients = async () => {
      setIsLoading(true);
      try {
        const data = await professionalApi.getClients();
        setClients(data);
      } catch (err: unknown) {
        setErrorMsg(getErrorMessage(err, "Không thể tải danh sách khách hàng."));
      } finally {
        setIsLoading(false);
      }
    };

    void loadClients();
  }, []);

  const openNotesModal = async (client: ClientItem) => {
    setSelectedClient(client);
    setIsLoadingNotes(true);
    setNoteFeedback("");
    try {
      const notesData = await professionalApi.getClientNotes(client.client_id);
      setNotes(notesData);
    } catch (err: unknown) {
      setNoteFeedback(getErrorMessage(err, "Không thể tải ghi chú tham vấn."));
    } finally {
      setIsLoadingNotes(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || !newNoteTitle || !newNoteContent) return;
    setIsAddingNote(true);
    try {
      const created = await professionalApi.createClientNote(selectedClient.client_id, {
        title: newNoteTitle,
        content: newNoteContent,
      });
      setNotes([created, ...notes]);
      setNewNoteTitle("");
      setNewNoteContent("");
      setNoteFeedback("Đã lưu ghi chú phiên tư vấn bảo mật.");
      setTimeout(() => setNoteFeedback(""), 3000);
    } catch (err: unknown) {
      setNoteFeedback(getErrorMessage(err, "Không thể lưu ghi chú."));
    } finally {
      setIsAddingNote(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    try {
      await professionalApi.deleteClientNote(noteId);
      setNotes(notes.filter((n) => n.id !== noteId));
    } catch (err: unknown) {
      setNoteFeedback(getErrorMessage(err, "Không thể xóa ghi chú."));
    }
  };

  const filteredClients = clients.filter((c) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.client_name.toLowerCase().includes(q) ||
      (c.client_email && c.client_email.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#F7F5FF]">Danh Sách Khách Hàng & Phiên</h1>
          <p className="text-xs text-[#A6A0BF] mt-1">
            Chỉ hiển thị những khách hàng đã từng hoặc đang có lịch đặt hẹn với bạn
          </p>
        </div>

        {/* Search */}
        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-[#716A8E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Tìm theo tên, email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-[#171329] border border-[#302848] text-[#F7F5FF] text-xs focus:outline-none focus:border-[#49C8DC]"
          />
        </div>
      </div>

      {/* Privacy Guarantee Banner */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-[#171329] to-[#211B38] border border-[#302848] flex items-start gap-3.5">
        <div className="p-2 rounded-xl bg-[#10B981]/15 text-[#10B981] flex-shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="text-xs">
          <h3 className="font-bold text-[#F7F5FF]">Cam kết bảo mật & Quyền riêng tư Y tế</h3>
          <p className="text-[#A6A0BF] mt-0.5 leading-relaxed">
            Hệ thống tuân thủ nguyên tắc không tự động tiết lộ nhật ký tâm trạng cá nhân, câu trả lời bài test sàng lọc tâm lý (PHQ-9/GAD-7) hay lịch sử trò chuyện với AI của khách hàng. Mọi ghi chú lâm sàng được lưu trữ riêng biệt dưới quyền sở hữu của bạn.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#FF4D8D]/15 border border-[#FF4D8D]/30 text-[#FF4D8D] text-xs">
          {errorMsg}
        </div>
      )}

      {/* Clients Grid */}
      {isLoading ? (
        <div className="py-16 text-center text-xs text-[#A6A0BF]">Đang tải danh sách khách hàng...</div>
      ) : filteredClients.length === 0 ? (
        <div className="astra-card p-12 text-center space-y-2">
          <Users className="w-10 h-10 text-[#716A8E] mx-auto opacity-40" />
          <p className="text-sm font-semibold text-[#F7F5FF]">Chưa có khách hàng nào</p>
          <p className="text-xs text-[#716A8E]">Khi có người dùng đặt lịch hẹn với bạn, thông tin khách hàng sẽ hiển thị tại đây.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredClients.map((client) => {
            const hasActive =
              client.latest_status === "confirmed" || client.latest_status === "pending";
            return (
              <div
                key={client.client_id}
                className="astra-card p-5 space-y-4 hover:border-[#49C8DC]/40 transition-colors flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#6457E8] to-[#49C8DC] flex items-center justify-center text-white text-sm font-bold">
                        {client.client_name ? client.client_name[0].toUpperCase() : "U"}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#F7F5FF] leading-tight">
                          {client.client_name}
                        </h3>
                        <p className="text-[11px] text-[#716A8E] truncate max-w-[160px]">
                          {client.client_email || "Không có email"}
                        </p>
                      </div>
                    </div>
                    {hasActive && (
                      <span className="px-2 py-0.5 rounded-md bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 text-[10px] font-bold">
                        Lịch sắp tới
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-[#302848]">
                    <div className="p-2 rounded-lg bg-[#171329]">
                      <span className="text-[10px] text-[#716A8E] block">Phiên hoàn tất</span>
                      <span className="font-bold text-[#49C8DC]">
                        {client.completed_appointments}/{client.total_appointments} phiên
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-[#171329]">
                      <span className="text-[10px] text-[#716A8E] block">Lịch gần nhất</span>
                      <span className="font-mono text-[#F7F5FF] text-[11px] truncate block">
                        {client.last_appointment_time || "Chưa có"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Action Button */}
                <button
                  type="button"
                  onClick={() => openNotesModal(client)}
                  className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-[#6457E8]/20 hover:bg-[#6457E8]/30 border border-[#6457E8]/40 text-[#F7F5FF] text-xs font-semibold transition-colors"
                >
                  <FileText className="w-3.5 h-3.5 text-[#49C8DC]" />
                  <span>Ghi chú phiên tư vấn ({client.notes_count})</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Confidential Notes Modal */}
      {selectedClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-2xl astra-card p-6 space-y-4 max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[#302848] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#F7F5FF] flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#FFCB24]" />
                  <span>Ghi chú bảo mật cho: {selectedClient.client_name}</span>
                </h3>
                <p className="text-[11px] text-[#716A8E] mt-0.5">
                  Chỉ riêng bạn mới có quyền xem và chỉnh sửa những ghi chú này.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClient(null)}
                className="p-1 text-[#A6A0BF] hover:text-[#F7F5FF]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {noteFeedback && (
              <div className="p-2.5 rounded-lg bg-[#6457E8]/20 border border-[#6457E8]/40 text-xs text-[#F7F5FF]">
                {noteFeedback}
              </div>
            )}

            {/* Add note form */}
            <form onSubmit={handleAddNote} className="space-y-3 p-3.5 rounded-xl bg-[#171329] border border-[#302848]">
              <input
                type="text"
                placeholder="Tiêu đề ghi chú (VD: Phiên 1 - Đánh giá lo âu ban đầu)..."
                value={newNoteTitle}
                onChange={(e) => setNewNoteTitle(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg bg-[#211B38] border border-[#302848] text-xs text-[#F7F5FF] focus:outline-none focus:border-[#49C8DC]"
              />
              <textarea
                rows={3}
                placeholder="Nội dung tiến trình tham vấn, nhận xét tâm lý, bài tập giao về nhà..."
                value={newNoteContent}
                onChange={(e) => setNewNoteContent(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg bg-[#211B38] border border-[#302848] text-xs text-[#F7F5FF] focus:outline-none focus:border-[#49C8DC]"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isAddingNote}
                  className="px-4 py-1.5 rounded-lg bg-[#6457E8] hover:bg-[#786DF0] text-white text-xs font-semibold flex items-center gap-1.5 shadow-glow disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAddingNote ? "Đang lưu..." : "Lưu ghi chú"}</span>
                </button>
              </div>
            </form>

            {/* Notes List */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {isLoadingNotes ? (
                <div className="py-8 text-center text-xs text-[#716A8E]">Đang tải ghi chú...</div>
              ) : notes.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#716A8E]">
                  Chưa có ghi chú lâm sàng nào cho khách hàng này.
                </div>
              ) : (
                notes.map((note) => (
                  <div
                    key={note.id}
                    className="p-3.5 rounded-xl bg-[#171329] border border-[#302848] space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-[#F7F5FF]">{note.title}</h4>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-[#716A8E]">
                          {note.created_at ? new Date(note.created_at).toLocaleDateString("vi-VN") : ""}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(note.id)}
                          className="p-1 text-[#A6A0BF] hover:text-[#FF4D8D]"
                          title="Xóa ghi chú"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-[#A6A0BF] whitespace-pre-line leading-relaxed">
                      {note.content}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
