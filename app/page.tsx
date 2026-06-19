"use client";

import { useState, useEffect, useRef } from "react";
import { collection, query, orderBy, limit, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";

interface TicketResult {
  id: string;
  subject: string;
  category: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | string;
  summary: string;
  suggestedResponse: string;
  rawContent?: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "model";
  content: string;
}

export default function Home() {
  const [activeTab, setActiveTab] = useState<"input" | "control">("input");

  // Estados del Formulario de Clasificación
  const [ticketText, setTicketText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<TicketResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Estados del Centro de Control
  const [recentTickets, setRecentTickets] = useState<TicketResult[]>([]);
  const [isFetchingTickets, setIsFetchingTickets] = useState(false);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);

  // Estados del Chat Contextual
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "model",
      content: "¡Hola! Soy Clarita, tu asistente del Centro de Control. ¿En qué puedo ayudarte hoy?",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);

  // Recupera los 10 tickets más recientes desde Firestore (Cliente)
  const fetchRecentTickets = async () => {
    setIsFetchingTickets(true);
    try {
      const q = query(collection(db, "tickets"), orderBy("createdAt", "desc"), limit(10));
      const querySnapshot = await getDocs(q);
      const list: TicketResult[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        list.push({
          id: doc.id,
          subject: data.subject || "Sin asunto",
          category: data.category || "General",
          priority: data.priority || "LOW",
          summary: data.summary || "",
          suggestedResponse: data.suggestedResponse || "",
          rawContent: data.rawContent || "",
        });
      });
      setRecentTickets(list);
    } catch (err) {
      console.error("Error al consultar tickets en el cliente:", err);
    } finally {
      setIsFetchingTickets(false);
    }
  };

  // Cargar tickets cuando se ingresa a la pestaña del Centro de Control
  useEffect(() => {
    if (activeTab === "control") {
      fetchRecentTickets();
    }
  }, [activeTab]);

  // Auto-scroll del chat hacia el último mensaje recibido
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, isChatLoading]);

  // Envío del Formulario del Ticket
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketText.trim() || isLoading) return;

    setIsLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/tickets", {
        method: "POST",
        headers: {
          "Content-Type": "text/plain",
        },
        body: ticketText,
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Hubo un problema al procesar el ticket.");
      }

      setResult(data.ticket);
      fetchRecentTickets(); // Actualiza el Centro de Control de fondo
    } catch (err: any) {
      console.error("Error al enviar el ticket:", err);
      setError(err.message || "Ocurrió un error inesperado.");
    } finally {
      setIsLoading(false);
    }
  };

  // Copiar respuesta sugerida al portapapeles
  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Error al copiar texto:", err);
    }
  };

  // Envío del Mensaje en el Chat Contextual
  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || isChatLoading) return;

    const userMsg: ChatMessage = {
      id: Math.random().toString(),
      role: "user",
      content: chatInput,
    };

    const updatedMessages = [...chatMessages, userMsg];
    setChatMessages(updatedMessages);
    setChatInput("");
    setIsChatLoading(true);
    setChatError(null);

    try {
      const formatted = updatedMessages.map((m) => ({
        role: m.role,
        parts: [{ text: m.content }],
      }));

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ messages: formatted }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Hubo un problema en el chat.");
      }

      const modelMsg: ChatMessage = {
        id: Math.random().toString(),
        role: "model",
        content: data.reply,
      };

      setChatMessages((prev) => [...prev, modelMsg]);
    } catch (err: any) {
      console.error("Error de chat:", err);
      setChatError(err.message || "No se pudo obtener una respuesta.");
    } finally {
      setIsChatLoading(false);
    }
  };

  // Helper de estilos visuales para prioridades
  const getPriorityStyle = (priority: string) => {
    const cleanPriority = String(priority).toUpperCase();
    switch (cleanPriority) {
      case "HIGH":
        return {
          bg: "bg-rose-50 border-rose-100/80 text-rose-700",
          dot: "bg-rose-500",
          label: "Alta Prioridad",
        };
      case "MEDIUM":
        return {
          bg: "bg-amber-50 border-amber-100/80 text-amber-700",
          dot: "bg-amber-500",
          label: "Media Prioridad",
        };
      case "LOW":
      default:
        return {
          bg: "bg-emerald-50 border-emerald-100/80 text-emerald-700",
          dot: "bg-emerald-500",
          label: "Baja Prioridad",
        };
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] font-sans antialiased text-[#1D1D1F] flex flex-col justify-between py-10 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-5xl mx-auto flex-1 flex flex-col justify-center py-4">
        
        {/* Header de la Aplicación */}
        <header className="text-center mb-8 space-y-2">
          <div className="inline-flex items-center justify-center p-3 bg-white rounded-2xl shadow-sm border border-zinc-200/50 mb-2">
            <svg className="w-6 h-6 text-zinc-950" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
            </svg>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">
            Smart Ticket
          </h1>
          <p className="text-zinc-500 text-sm max-w-sm mx-auto">
            Automatización inteligente de soporte técnico y análisis de tickets en tiempo real con Inteligencia Artificial.
          </p>
        </header>

        {/* Control de Pestañas (Tabs) */}
        <div className="flex justify-center mb-8">
          <div className="bg-zinc-200/60 p-1 rounded-2xl inline-flex gap-1 border border-zinc-300/30 shadow-inner select-none">
            <button
              onClick={() => setActiveTab("input")}
              className={`px-6 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer ${
                activeTab === "input"
                  ? "bg-white text-zinc-950 shadow-sm"
                  : "text-zinc-500 hover:text-zinc-800"
              }`}
            >
              Ingreso de Ticket
            </button>
            <button
              onClick={() => setActiveTab("control")}
              className={`px-6 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer ${
                activeTab === "control"
                  ? "bg-white text-zinc-950 shadow-sm"
                  : "text-zinc-500 hover:text-zinc-800"
              }`}
            >
              Centro de Control
            </button>
          </div>
        </div>

        {/* Contenido Dinámico de la Pestaña */}
        <div className="transition-all duration-300">
          
          {/* PESTAÑA 1: INGRESO DE TICKET */}
          {activeTab === "input" && (
            <div className="max-w-2xl mx-auto space-y-6">
              
              {/* Tarjeta del Formulario */}
              <div className="bg-white border border-zinc-200/60 rounded-[2rem] shadow-[0_8px_40px_-12px_rgba(0,0,0,0.04)] overflow-hidden">
                <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-4">
                  <div className="relative">
                    <textarea
                      value={ticketText}
                      onChange={(e) => setTicketText(e.target.value)}
                      placeholder="Escribe o pega el contenido del ticket de soporte aquí..."
                      disabled={isLoading}
                      className="w-full min-h-[160px] max-h-[300px] text-zinc-800 placeholder-zinc-400 bg-transparent border-none outline-none resize-y text-base sm:text-lg leading-relaxed focus:ring-0 p-0"
                    />
                  </div>
                  
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pt-4 border-t border-zinc-100 gap-4">
                    <span className="text-xs text-zinc-400 font-medium">
                      {ticketText.trim().length} caracteres ingresados
                    </span>
                    <button
                      type="submit"
                      disabled={isLoading || !ticketText.trim()}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-zinc-900 hover:bg-zinc-800 disabled:bg-zinc-200 text-white disabled:text-zinc-400 rounded-2xl text-sm font-medium transition-all duration-200 hover:shadow-md active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed select-none"
                    >
                      {isLoading ? (
                        <>
                          <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-zinc-400" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                          </svg>
                          Procesando...
                        </>
                      ) : (
                        <>
                          <span>Clasificar Ticket</span>
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                          </svg>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>

              {/* Mensaje de Error */}
              {error && (
                <div className="p-4 bg-rose-50 border border-rose-100 text-rose-800 rounded-2xl text-sm flex items-start gap-3">
                  <svg className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <div className="flex-1 font-medium">{error}</div>
                </div>
              )}

              {/* Resultados de Clasificación */}
              {result && (
                <div className="bg-white border border-zinc-200/60 rounded-[2rem] shadow-[0_12px_45px_-12px_rgba(0,0,0,0.05)] overflow-hidden transition-all duration-300">
                  <div className="p-6 sm:p-8 space-y-6">
                    
                    {/* Asunto del Ticket y Categorías */}
                    <div className="space-y-4">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Asunto del ticket</span>
                        <h2 className="text-xl sm:text-2xl font-semibold text-zinc-950 tracking-tight mt-0.5">
                          {result.subject}
                        </h2>
                      </div>
                      
                      <div className="flex flex-wrap gap-2 pt-1">
                        {/* Indicador de Prioridad */}
                        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${getPriorityStyle(result.priority).bg}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${getPriorityStyle(result.priority).dot}`} />
                          <span>{getPriorityStyle(result.priority).label}</span>
                        </div>
                        
                        {/* Indicador de Categoría */}
                        <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium border border-zinc-200 bg-zinc-50 text-zinc-600">
                          <span>Categoría:</span>
                          <span className="font-semibold text-zinc-800">{result.category}</span>
                        </div>
                      </div>
                    </div>

                    {/* Resumen */}
                    <div className="pt-5 border-t border-zinc-100">
                      <h3 className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-2">Resumen ejecutivo</h3>
                      <p className="text-zinc-600 text-sm sm:text-base leading-relaxed bg-zinc-50/50 p-4 rounded-2xl border border-zinc-100">
                        {result.summary}
                      </p>
                    </div>

                    {/* Respuesta Sugerida */}
                    <div className="pt-5 border-t border-zinc-100 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Respuesta sugerida</h3>
                        <button
                          onClick={() => handleCopy(result.suggestedResponse)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-zinc-50 text-zinc-600 hover:text-zinc-900 border border-zinc-200 hover:border-zinc-300 rounded-xl text-xs font-medium transition-all duration-200 active:scale-[0.97] cursor-pointer shadow-sm select-none"
                        >
                          {copied ? (
                            <>
                              <svg className="w-3.5 h-3.5 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                              </svg>
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                              </svg>
                              <span>Copiar respuesta</span>
                            </>
                          )}
                        </button>
                      </div>
                      <div className="text-zinc-800 text-sm sm:text-base leading-relaxed bg-zinc-50/70 border border-zinc-100 p-5 rounded-[1.5rem] italic whitespace-pre-line relative">
                        "{result.suggestedResponse}"
                      </div>
                    </div>

                  </div>
                </div>
              )}

            </div>
          )}

          {/* PESTAÑA 2: CENTRO DE CONTROL (SPLIT SCREEN) */}
          {activeTab === "control" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch h-[600px] sm:h-[650px] lg:h-[600px]">
              
              {/* Panel Izquierdo: Lista de Tickets Recientes */}
              <div className="lg:col-span-5 bg-white border border-zinc-200/60 rounded-[2rem] shadow-[0_8px_40px_-12px_rgba(0,0,0,0.04)] overflow-hidden flex flex-col h-[300px] lg:h-full">
                
                {/* Cabecera del Panel */}
                <div className="p-5 border-b border-zinc-100 flex items-center justify-between bg-zinc-50/50">
                  <div>
                    <h2 className="text-sm sm:text-base font-semibold text-zinc-900">Tickets Recientes</h2>
                    <p className="text-[10px] sm:text-xs text-zinc-400 font-medium">Últimos 10 guardados en Firestore</p>
                  </div>
                  <button
                    onClick={fetchRecentTickets}
                    disabled={isFetchingTickets}
                    className="p-1.5 text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 rounded-lg transition-all"
                    title="Actualizar Feed"
                  >
                    <svg className={`w-4 h-4 ${isFetchingTickets ? "animate-spin text-zinc-900" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 7.89H18" />
                    </svg>
                  </button>
                </div>

                {/* Cuerpo del Feed */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {isFetchingTickets && recentTickets.length === 0 ? (
                    <div className="h-full flex items-center justify-center">
                      <div className="flex flex-col items-center gap-2">
                        <svg className="animate-spin h-5 w-5 text-zinc-500" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        <span className="text-xs text-zinc-400">Cargando tickets...</span>
                      </div>
                    </div>
                  ) : recentTickets.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-2">
                      <svg className="w-8 h-8 text-zinc-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0a2 2 0 01-2 2H6a2 2 0 01-2-2m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5" />
                      </svg>
                      <p className="text-xs font-semibold text-zinc-500">No hay tickets clasificados</p>
                      <p className="text-[10px] text-zinc-400 max-w-[180px]">Ingresa y clasifica un ticket para verlo listado aquí.</p>
                    </div>
                  ) : (
                    recentTickets.map((ticket) => {
                      const isSelected = selectedTicketId === ticket.id;
                      return (
                        <div
                          key={ticket.id}
                          onClick={() => setSelectedTicketId(isSelected ? null : ticket.id)}
                          className={`p-3.5 border rounded-2xl cursor-pointer transition-all duration-200 ${
                            isSelected
                              ? "bg-zinc-50 border-zinc-900 shadow-sm"
                              : "bg-zinc-50/20 border-zinc-200/60 hover:bg-zinc-50/70 hover:border-zinc-300"
                          }`}
                        >
                          <div className="flex justify-between items-start gap-2 mb-1.5">
                            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                              {ticket.category}
                            </span>
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${getPriorityStyle(ticket.priority).dot}`} />
                          </div>
                          <h4 className="text-xs font-bold text-zinc-800 line-clamp-1">
                            {ticket.subject}
                          </h4>
                          
                          {/* Vista Detallada de Tarjeta Seleccionada */}
                          {isSelected && (
                            <div className="mt-3 pt-3 border-t border-zinc-200/60 text-[11px] text-zinc-600 space-y-2">
                              <p className="leading-relaxed bg-white p-2.5 rounded-xl border border-zinc-200/40">
                                <strong>Resumen:</strong> {ticket.summary}
                              </p>
                              <div className="bg-white p-2.5 rounded-xl border border-zinc-200/40 space-y-1">
                                <div className="flex items-center justify-between">
                                  <strong>Respuesta Sugerida:</strong>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCopy(ticket.suggestedResponse);
                                    }}
                                    className="text-[9px] px-1.5 py-0.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-600 rounded"
                                  >
                                    Copiar
                                  </button>
                                </div>
                                <p className="italic leading-normal text-zinc-700">
                                  "{ticket.suggestedResponse}"
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Panel Derecho: Chat Contextual Interactivo */}
              <div className="lg:col-span-7 bg-white border border-zinc-200/60 rounded-[2rem] shadow-[0_8px_40px_-12px_rgba(0,0,0,0.04)] overflow-hidden flex flex-col h-[380px] lg:h-full">
                
                {/* Cabecera del Chat */}
                <div className="p-5 border-b border-zinc-100 flex items-center gap-3 bg-zinc-50/50">
                  <div className="p-2 bg-zinc-900 rounded-xl text-white">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                    </svg>
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-semibold text-zinc-900">Asistente de Control</h2>
                    <p className="text-[10px] sm:text-xs text-zinc-400 font-medium">Gemini responde con el contexto de los tickets de la izquierda</p>
                  </div>
                </div>

                {/* Historial de Mensajes */}
                <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-zinc-50/40 flex flex-col">
                  {chatMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`max-w-[85%] p-3.5 rounded-2xl text-xs sm:text-sm leading-relaxed shadow-sm ${
                        m.role === "user"
                          ? "bg-zinc-900 text-white self-end ml-auto rounded-tr-none"
                          : "bg-white border border-zinc-200/60 text-zinc-800 self-start mr-auto rounded-tl-none"
                      }`}
                    >
                      <p className="whitespace-pre-line">{m.content}</p>
                    </div>
                  ))}

                  {isChatLoading && (
                    <div className="bg-white border border-zinc-200/60 text-zinc-800 self-start mr-auto rounded-2xl rounded-tl-none p-3.5 max-w-[85%] shadow-sm flex items-center gap-2">
                      <svg className="animate-spin h-3.5 w-3.5 text-zinc-500" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      <span className="text-xs text-zinc-400 font-medium">Pensando...</span>
                    </div>
                  )}

                  {chatError && (
                    <div className="p-3 bg-rose-50 border border-rose-100 text-rose-800 rounded-xl text-xs self-center font-medium">
                      Error: {chatError}
                    </div>
                  )}
                  
                  <div ref={chatEndRef} />
                </div>

                {/* Entrada de Mensajes del Chat */}
                <form onSubmit={handleSendChatMessage} className="p-4 border-t border-zinc-100 bg-white flex items-center gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={
                      isChatLoading
                        ? "Espera que responda..."
                        : "¿Qué problemas reportan? ¿Cuántos tickets hay?..."
                    }
                    disabled={isChatLoading}
                    className="flex-1 bg-zinc-50 border border-zinc-200/70 focus:border-zinc-300 rounded-xl px-4 py-2.5 outline-none text-xs sm:text-sm text-zinc-800 placeholder-zinc-400 transition-all focus:ring-0"
                  />
                  <button
                    type="submit"
                    disabled={isChatLoading || !chatInput.trim()}
                    className="p-2.5 bg-zinc-900 hover:bg-zinc-800 disabled:bg-zinc-100 text-white disabled:text-zinc-400 rounded-xl transition-all active:scale-[0.96] cursor-pointer disabled:cursor-not-allowed select-none shrink-0"
                  >
                    <svg className="w-4 h-4 transform rotate-90" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                    </svg>
                  </button>
                </form>

              </div>

            </div>
          )}

        </div>

      </div>

      {/* Footer Minimalista */}
      <footer className="text-center py-4 text-xs text-zinc-400 font-medium">
        Smart Ticket Classifier &copy; {new Date().getFullYear()} &middot; Diseñado con 🖤
      </footer>
    </div>
  );
}
