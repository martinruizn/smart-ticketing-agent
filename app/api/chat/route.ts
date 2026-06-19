import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { db } from "@/lib/firebase";
import { collection, getDocs, query, orderBy, limit } from "firebase/firestore";

// Lógica de reintentos y fallback para llamadas de Chat con Gemini
async function callGeminiChatWithRetry(
  ai: GoogleGenAI,
  contents: any[],
  systemInstruction: string
): Promise<string> {
  const maxRetries = 3;
  const delayMs = 2000;
  let lastError: any = null;

  // 1. Intentos de chat con gemini-2.5-flash
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`[Gemini Chat] Intentando generar respuesta con gemini-2.5-flash (Intento ${attempt}/${maxRetries})...`);
      
      const modelResponse = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents,
        config: {
          systemInstruction,
        },
      });

      const responseText = modelResponse.text;
      if (responseText) {
        return responseText;
      }
      throw new Error("Respuesta vacía recibida del modelo Gemini.");
    } catch (error: any) {
      lastError = error;
      console.warn(
        `[Gemini Chat] Intento ${attempt} fallido con gemini-2.5-flash. Error: ${error.message || error}`
      );

      if (attempt < maxRetries) {
        console.log(`[Gemini Chat] Esperando ${delayMs / 1000} segundos antes de reintentar...`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  // 2. Fallback a gemini-1.5-flash
  console.warn(
    `[Gemini Chat] Todos los ${maxRetries} intentos con gemini-2.5-flash fallaron. Iniciando fallback con gemini-1.5-flash...`
  );

  try {
    const fallbackResponse = await ai.models.generateContent({
      model: "gemini-1.5-flash",
      contents,
      config: {
        systemInstruction,
      },
    });

    const responseText = fallbackResponse.text;
    if (responseText) {
      return responseText;
    }
    throw new Error("Respuesta vacía recibida del modelo de fallback Gemini.");
  } catch (fallbackError: any) {
    console.error(
      `[Gemini Chat] Error en el modelo de fallback gemini-1.5-flash: ${fallbackError.message || fallbackError}`
    );
    throw new Error(
      `No se pudo responder en el chat. El modelo principal 'gemini-2.5-flash' falló tras ${maxRetries} intentos (último error: ${
        lastError.message || lastError
      }). El modelo de fallback 'gemini-1.5-flash' también falló (error: ${fallbackError.message || fallbackError}).`
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const messages = body.messages || [];

    if (!Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json(
        { error: "Petición inválida. Se requiere un arreglo de mensajes ('messages')." },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.error("GEMINI_API_KEY no está definida en las variables de entorno.");
      return NextResponse.json(
        { error: "La llave de API de Gemini no está configurada en el servidor." },
        { status: 500 }
      );
    }

    // 1. Obtener los últimos 10 tickets clasificados en Firestore
    let formattedTickets = "No hay tickets recientes en la base de datos.";
    try {
      const ticketsRef = collection(db, "tickets");
      const q = query(ticketsRef, orderBy("createdAt", "desc"), limit(10));
      const querySnapshot = await getDocs(q);
      const ticketsList: any[] = [];
      
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        ticketsList.push({
          id: doc.id,
          subject: data.subject || "Sin asunto",
          category: data.category || "General",
          priority: data.priority || "LOW",
          summary: data.summary || "",
          suggestedResponse: data.suggestedResponse || "",
          rawContent: data.rawContent || ""
        });
      });

      if (ticketsList.length > 0) {
        formattedTickets = ticketsList
          .map((ticket, index) => {
            return `Ticket #${index + 1}:
ID: ${ticket.id}
Asunto: ${ticket.subject}
Categoría: ${ticket.category}
Prioridad: ${ticket.priority}
Resumen: ${ticket.summary}
Respuesta Sugerida: ${ticket.suggestedResponse}
Contenido Original: ${ticket.rawContent}
-----------------------------`;
          })
          .join("\n\n");
      }
    } catch (dbError) {
      console.error("Error al recuperar los tickets para el contexto del chat:", dbError);
      formattedTickets = "Error al recuperar tickets recientes de Firestore. Procede con asistencia general.";
    }

    // 2. Definir las instrucciones del sistema contextuales
    const systemInstruction = `Eres un asistente de soporte técnico altamente profesional en el Centro de Control de Smart Ticket.
Tu objetivo es responder las consultas del operador del centro de soporte basándote en el contexto real de los últimos tickets recibidos.

A continuación tienes la lista de los últimos 10 tickets clasificados y guardados en el sistema. Utiliza esta información como contexto exclusivo para responder preguntas específicas sobre el estado del soporte, problemas recurrentes, categorías comunes o para ayudar a redactar mejores respuestas.

LISTA DE TICKETS RECIENTES:
${formattedTickets}

Instrucciones adicionales:
1. Sé conciso, preciso y profesional.
2. Si te preguntan sobre estadísticas (por ejemplo: cuántos tickets de facturación hay, qué prioridades son altas, etc.), realiza el conteo basándote únicamente en la lista de tickets que se te ha proporcionado arriba.
3. Si la respuesta no se puede deducir del contexto proporcionado, dile que que reintente.`;

    const ai = new GoogleGenAI({ apiKey });

    // 3. Dar formato al historial de chat en el formato esperado por el SDK de Gemini
    const contents = messages.map((m: any) => ({
      role: m.role === "model" ? "model" : "user",
      parts: Array.isArray(m.parts)
        ? m.parts
        : [{ text: typeof m.content === "string" ? m.content : String(m.content || "") }],
    }));

    // 4. Llamar a la API de Gemini con reintentos
    const reply = await callGeminiChatWithRetry(ai, contents, systemInstruction);

    return NextResponse.json({
      success: true,
      reply,
    });
  } catch (error: any) {
    console.error("Error en API de Chat del Centro de Control:", error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || "Ocurrió un error inesperado al procesar el mensaje en el chat.",
      },
      { status: 500 }
    );
  }
}
