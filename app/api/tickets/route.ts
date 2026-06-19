import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { db } from "@/lib/firebase";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";

// Definimos el esquema estructurado esperado de la respuesta usando OpenAPI Schema
const ticketSchema = {
  type: "OBJECT",
  properties: {
    subject: {
      type: "STRING",
      description: "Un asunto corto y descriptivo para el ticket.",
    },
    category: {
      type: "STRING",
      description: "Clasificación de categoría (ej. Facturación, Soporte Técnico, Acceso de Cuenta, Reporte de Bug, Consulta General).",
    },
    priority: {
      type: "STRING",
      description: "Severidad o urgencia del problema: LOW, MEDIUM, o HIGH.",
      enum: ["LOW", "MEDIUM", "HIGH"],
    },
    summary: {
      type: "STRING",
      description: "Un resumen ejecutivo conciso del problema descrito.",
    },
    suggestedResponse: {
      type: "STRING",
      description: "Una plantilla de respuesta pulida, amable y profesional para resolver o acusar recibo al usuario.",
    },
  },
  required: ["subject", "category", "priority", "summary", "suggestedResponse"],
};

/**
 * Llama a la API de Gemini con reintentos y fallback.
 * Intenta usar 'gemini-2.5-flash' hasta 3 veces esperando 2 segundos entre intentos.
 * Si fallan todos los reintentos, realiza un fallback al modelo 'gemini-1.5-flash'.
 */
async function callGeminiWithRetry(
  ai: GoogleGenAI,
  textContent: string,
  schema: typeof ticketSchema
): Promise<any> {
  const maxRetries = 3;
  const delayMs = 2000;
  let lastError: any = null;
  const contents = `Classify the following support ticket:\n\n${textContent}`;

  // 1. Intentos de clasificación con gemini-2.5-flash
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`[Gemini API] Intentando clasificar con gemini-2.5-flash (Intento ${attempt}/${maxRetries})...`);
      
      const modelResponse = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents,
        config: {
          responseMimeType: "application/json",
          responseSchema: schema,
        },
      });

      const responseText = modelResponse.text;
      if (!responseText) {
        throw new Error("Respuesta vacía recibida del modelo Gemini.");
      }

      return JSON.parse(responseText);
    } catch (error: any) {
      lastError = error;
      console.warn(
        `[Gemini API] Intento ${attempt} fallido con gemini-2.5-flash. Error: ${error.message || error}`
      );

      if (attempt < maxRetries) {
        console.log(`[Gemini API] Esperando ${delayMs / 1000} segundos antes de reintentar...`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  // 2. Si fallaron todos los intentos, caemos a gemini-1.5-flash como fallback
  console.warn(
    `[Gemini API] Todos los ${maxRetries} intentos con gemini-2.5-flash fallaron. Iniciando fallback con gemini-1.5-flash...`
  );

  try {
    const fallbackResponse = await ai.models.generateContent({
      model: "gemini-1.5-flash",
      contents,
      config: {
        responseMimeType: "application/json",
        responseSchema: schema,
      },
    });

    const responseText = fallbackResponse.text;
    if (!responseText) {
      throw new Error("Respuesta vacía recibida del modelo de fallback Gemini.");
    }

    console.log(`[Gemini API] Clasificación exitosa usando el modelo de fallback gemini-1.5-flash.`);
    return JSON.parse(responseText);
  } catch (fallbackError: any) {
    console.error(
      `[Gemini API] Error en el modelo de fallback gemini-1.5-flash: ${fallbackError.message || fallbackError}`
    );
    throw new Error(
      `No se pudo clasificar el ticket. El modelo principal 'gemini-2.5-flash' falló tras ${maxRetries} intentos (último error: ${
        lastError.message || lastError
      }). El modelo de fallback 'gemini-1.5-flash' también falló (error: ${fallbackError.message || fallbackError}).`
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    // 1. Obtener el cuerpo de la petición como texto plano
    const textContent = await request.text();

    if (!textContent || textContent.trim() === "") {
      return NextResponse.json(
        { error: "El cuerpo de la petición debe contener texto con el contenido del ticket." },
        { status: 400 }
      );
    }

    // 2. Validar que la API Key de Gemini esté configurada
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.error("GEMINI_API_KEY no está definida en las variables de entorno.");
      return NextResponse.json(
        { error: "La llave de API de Gemini no está configurada en el servidor." },
        { status: 500 }
      );
    }

    // 3. Inicializar el SDK de Google Gen AI
    const ai = new GoogleGenAI({ apiKey });

    // 4. Obtener la clasificación del ticket con lógica robusta de reintentos
    const classifiedData = await callGeminiWithRetry(ai, textContent, ticketSchema);

    // 5. Guardar el ticket clasificado en Firestore
    const docRef = await addDoc(collection(db, "tickets"), {
      ...classifiedData,
      rawContent: textContent,
      createdAt: serverTimestamp(),
    });

    // 6. Retornar el objeto estructurado con el ID de Firestore
    return NextResponse.json(
      {
        success: true,
        id: docRef.id,
        ticket: {
          id: docRef.id,
          ...classifiedData,
        },
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("Error en API de clasificación de tickets:", error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || "Ocurrió un error inesperado al procesar el ticket.",
      },
      { status: 500 }
    );
  }
}
