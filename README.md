# Smart Ticket App

Plataforma de soporte inteligente desarrollada con Next.js, utilizando Firebase Firestore como base de datos en tiempo real y la API de Gemini (Google AI) para el análisis, categorización y respuesta automática de consultas.

## Requisitos Previos

Asegúrate de tener instalado en tu entorno local:
- [Node.js](https://nodejs.org/) (versión 18 o superior)
- Un gestor de paquetes como `npm`, `yarn` o `pnpm`.

## Instalación

1. Clona este repositorio o descarga el código fuente.
2. Instala las dependencias del proyecto ejecutando uno de los siguientes comandos en la raíz del proyecto:

```bash
npm install
# o
yarn install
# o
pnpm install
```

## Configuración de Variables de Entorno

Para que la aplicación funcione correctamente, es necesario configurar las claves de las APIs que gestionan la base de datos (Firestore) y la Inteligencia Artificial (Gemini).

1. Renombra o copia el archivo `.env.example` y llámalo `.env.local` en la raíz de tu proyecto.
2. Rellena las siguientes variables con tus credenciales:

```env
# Llave secreta de Google AI Studio (Para las respuestas automáticas)
GEMINI_API_KEY=tu_api_key_de_gemini_aqui

# Credenciales públicas de tu proyecto de Firebase
NEXT_PUBLIC_FIREBASE_API_KEY=tu_firebase_api_key_aqui
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=tu_proyecto.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=tu_proyecto_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=tu_proyecto.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=tu_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=tu_app_id
```

> **Nota de Adaptabilidad:**  
> Aunque este proyecto está configurado por defecto para usar **Firebase Firestore** y **Google Gemini**, la arquitectura modular permite intercambiar estos servicios fácilmente. Si lo prefieres, puedes vincular el proyecto con otras bases de datos (como **Supabase**, PostgreSQL, etc.) modificando los métodos en `lib/` y usar otros modelos de IA (como OpenAI o Claude) ajustando la ruta en la API (`app/api/chat/route.ts`).

## Iniciar el Servidor de Desarrollo

Una vez instaladas las dependencias y configuradas las variables de entorno, puedes levantar el proyecto en tu entorno local:

```bash
npm run dev
# o
yarn dev
# o
pnpm dev
```

Abre [http://localhost:3000](http://localhost:3000) en tu navegador para ver la aplicación en funcionamiento.
