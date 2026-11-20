"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  BotMessageSquare,
  Send,
  Sparkles,
  ShieldAlert,
  PhoneCall,
  User,
  Heart,
  RefreshCw,
  AlertCircle,
  HelpCircle
} from "lucide-react";
import { CRISIS_HOTLINE_VI } from "@/lib/utils";

interface ChatMessage {
  id: string;
  sender: "user" | "companion";
  text: string;
  isCrisisAlert?: boolean;
  timestamp: string;
}

export default function CompanionPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "msg_init",
      sender: "companion",
      text: "Xin chào bạn, mình là Trợ lý AI Đồng hành Mind Trace. Mình ở đây để lắng nghe bạn chia sẻ về cảm xúc, những điều băn khoăn hay những áp lực bạn đang trải qua hôm nay. Bạn đang cảm thấy thế nào?",
      timestamp: "17:00",
    },
  ]);
  const [inputText, setInputText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [hasCrisisTrigger, setHasCrisisTrigger] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Safety keyword detector for crisis escalation
  const checkCrisisKeywords = (text: string): boolean => {
    const crisisKeywords = [
      "tự tử",
      "chết",
      "tự hại",
      "muốn chết",
      "không muốn sống",
      "kết thúc cuộc sống",
      "cắt cổ tay",
      "nhảy lầu",
      "uống thuốc ngủ",
      "chấm dứt tất cả",
    ];
    const lower = text.toLowerCase();
    return crisisKeywords.some((kw) => lower.includes(kw));
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isTyping) return;

    const userMsg: ChatMessage = {
      id: "user_" + Date.now(),
      sender: "user",
      text: inputText,
      timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    const currentInput = inputText;
    setInputText("");
    setIsTyping(true);

    // Explicit Safety Layer: Crisis Signal Detection
    const isCrisis = checkCrisisKeywords(currentInput);
    if (isCrisis) {
      setHasCrisisTrigger(true);
      setTimeout(() => {
        const crisisResponse: ChatMessage = {
          id: "comp_" + Date.now(),
          sender: "companion",
          text: `Mình nhận thấy bạn đang trải qua cảm giác vô cùng đau đớn và bế tắc. Xin hãy nhớ rằng tính mạng và sự hiện diện của bạn vô cùng quý giá. Mình là một hệ thống AI hỗ trợ và không thể thay thế can thiệp y tế khẩn cấp. 

Xin vui lòng liên hệ ngay với Đường dây nóng Hỗ trợ Tâm lý Quốc gia: **${CRISIS_HOTLINE_VI.phone}** hoặc Cấp cứu Y tế **${CRISIS_HOTLINE_VI.emergencyPhone}** để có chuyên viên đồng hành trực tiếp cùng bạn lúc này.`,
          isCrisisAlert: true,
          timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
        };
        setMessages((prev) => [...prev, crisisResponse]);
        setIsTyping(false);
      }, 800);
      return;
    }

    // Try calling backend AI Chat or fallback to supportive response
    try {
      const res = await fetch("/api/v1/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: currentInput }),
      });

      if (res.ok) {
        const data = await res.json();
        setMessages((prev) => [
          ...prev,
          {
            id: "comp_" + Date.now(),
            sender: "companion",
            text: data.reply,
            timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
      } else {
        // Fallback empathetic responses
        setTimeout(() => {
          let reply = "Cảm ơn bạn đã tin tưởng chia sẻ cùng mình. Những cảm xúc bạn vừa bày tỏ là hoàn toàn tự nhiên khi đối diện với những áp lực cuộc sống. Bạn có muốn thử một bài tập hít thở chậm 3 phút, hoặc chia sẻ thêm về điều gì đang làm bạn bận tâm nhất không?";
          if (currentInput.toLowerCase().includes("mệt") || currentInput.toLowerCase().includes("áp lực")) {
            reply = "Nghe như bạn đã phải gánh vác rất nhiều việc trong thời gian qua. Đôi khi, việc cho phép bản thân nghỉ ngơi không phải là từ bỏ, mà là để sạc lại năng lượng. Bạn đã ăn uống đầy đủ hôm nay chưa?";
          }
          setMessages((prev) => [
            ...prev,
            {
              id: "comp_" + Date.now(),
              sender: "companion",
              text: reply,
              timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
            },
          ]);
        }, 700);
      }
    } catch {
      setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          {
            id: "comp_" + Date.now(),
            sender: "companion",
            text: "Mình luôn ở đây để lắng nghe. Bạn có thể dành thêm thời gian viết ra những suy nghĩ của mình vào phần Nhật ký cảm xúc để giải tỏa tâm trí nhé.",
            timestamp: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
      }, 700);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto pb-12 flex flex-col h-[calc(100vh-8rem)]">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[#302848]">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#6457E8] to-[#49C8DC] p-[1px] shadow-glow flex items-center justify-center">
            <div className="w-full h-full bg-[#090813] rounded-xl flex items-center justify-center">
              <BotMessageSquare className="w-4 h-4 text-[#FFCB24]" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-bold text-[#F7F5FF]">Trợ Lý AI Đồng Hành</h2>
              <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
            </div>
            <p className="text-[10px] text-[#A6A0BF]">Hỗ trợ lắng nghe & điều hòa cảm xúc 24/7</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] text-[#716A8E] hidden sm:inline">
            Không thay thế nhà trị liệu tâm lý
          </span>
        </div>
      </div>

      {/* Persistent Crisis Help Banner if triggered */}
      {hasCrisisTrigger && (
        <div className="p-3 rounded-xl bg-[#FF4D8D]/20 border border-[#FF4D8D] flex items-center justify-between text-xs text-[#F7F5FF]">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#FF4D8D] animate-bounce" />
            <span>Bạn đang trong giai đoạn khó khăn? Đừng ngại liên hệ người giúp đỡ:</span>
          </div>
          <a
            href={`tel:${CRISIS_HOTLINE_VI.phone}`}
            className="px-3 py-1 rounded-lg bg-[#FF4D8D] text-white font-bold text-xs flex items-center gap-1"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>{CRISIS_HOTLINE_VI.phone}</span>
          </a>
        </div>
      )}

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto space-y-4 p-4 astra-card">
        {messages.map((msg) => {
          const isUser = msg.sender === "user";
          return (
            <div
              key={msg.id}
              className={`flex items-start gap-2.5 ${isUser ? "flex-row-reverse" : "flex-row"}`}
            >
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs flex-shrink-0 ${
                  isUser
                    ? "bg-[#6457E8] text-white"
                    : "bg-[#211B38] border border-[#6457E8]/50 text-[#FFCB24]"
                }`}
              >
                {isUser ? <User className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
              </div>

              <div
                className={`max-w-[80%] rounded-2xl p-3.5 text-xs leading-relaxed ${
                  msg.isCrisisAlert
                    ? "bg-[#FF4D8D]/15 border-2 border-[#FF4D8D] text-[#F7F5FF]"
                    : isUser
                    ? "bg-[#6457E8] text-white rounded-tr-none"
                    : "bg-[#171329] border border-[#302848] text-[#F7F5FF] rounded-tl-none"
                }`}
              >
                <p className="whitespace-pre-line">{msg.text}</p>
                <span className="text-[9px] opacity-60 mt-1 block text-right">{msg.timestamp}</span>
              </div>
            </div>
          );
        })}

        {isTyping && (
          <div className="flex items-center gap-2 text-xs text-[#716A8E] pl-2">
            <Sparkles className="w-3.5 h-3.5 animate-spin text-[#6457E8]" />
            <span>Mind Trace AI đang lắng nghe và suy ngẫm...</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Box */}
      <form onSubmit={handleSendMessage} className="relative">
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Tâm sự cùng Mind Trace AI (Tiếng Việt)..."
          className="w-full bg-[#171329] border border-[#302848] rounded-2xl pl-4 pr-12 py-3 text-xs text-[#F7F5FF] placeholder-[#716A8E] focus:outline-none focus:border-[#6457E8]"
        />
        <button
          type="submit"
          disabled={!inputText.trim() || isTyping}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-xl gradient-btn-primary text-white disabled:opacity-40"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>

      <p className="text-[9px] text-[#716A8E] text-center">
        AI không kê đơn thuốc, không đưa ra chẩn đoán tâm thần chính thức. Mọi thông tin tuân thủ quy chuẩn bảo mật y tế.
      </p>
    </div>
  );
}

