import { Router, Request, Response } from "express";
import { GoogleGenAI } from "@google/genai";

const MODEL = "gemini-helium";

const LANGUAGE_NAMES: Record<string, string> = {
  fr: "français",
  en: "anglais",
  ar: "arabe",
  es: "espagnol",
};

const getLanguageName = (lang: unknown): string => {
  if (typeof lang === "string" && LANGUAGE_NAMES[lang]) {
    return LANGUAGE_NAMES[lang];
  }
  return "français";
};

const getLocale = (lang: unknown): string => (lang === "ar" ? "ar-DZ" : "fr-FR");

let aiClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

function getAi(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw Object.assign(new Error("GEMINI_API_KEY is not configured on the server."), {
      status: 500,
    });
  }
  if (!aiClient || cachedApiKey !== apiKey) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    cachedApiKey = apiKey;
  }
  return aiClient;
}

function getFileContentBlock(fileData?: { mimeType?: unknown; data?: unknown }) {
  if (
    !fileData ||
    typeof fileData.mimeType !== "string" ||
    typeof fileData.data !== "string" ||
    !fileData.mimeType.trim() ||
    !fileData.data.trim()
  ) {
    return null;
  }

  const mimeType = fileData.mimeType.trim();
  const data = fileData.data.trim();

  if (mimeType.startsWith("image/")) {
    return { type: "image" as const, mime_type: mimeType, data };
  }
  if (mimeType.startsWith("audio/")) {
    return { type: "audio" as const, mime_type: mimeType, data };
  }
  if (mimeType.startsWith("video/")) {
    return { type: "video" as const, mime_type: mimeType, data };
  }
  return { type: "document" as const, mime_type: mimeType, data };
}

function handleError(res: Response, error: unknown, context: string) {
  const err = error as { status?: number; statusCode?: number; message?: string };
  const rawStatus = Number(err?.status ?? err?.statusCode);
  const status = Number.isFinite(rawStatus) && rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
  const message = err?.message || `Failed to process ${context}.`;
  console.error(`Error in ${context} (${status}): ${message}`);

  if (status === 403 || /reported as leaked|API_KEY_INVALID|API key not valid/i.test(message)) {
    res.status(status).json({
      error: "The configured Gemini API key is invalid or blocked. Please update GEMINI_API_KEY in Settings > Secrets with a new key.",
    });
    return;
  }

  res.status(status).json({ error: message });
}

function asArray<T = any>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function asSafeString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function parseFunctionArgs(args: unknown): Record<string, any> {
  if (args && typeof args === "object" && !Array.isArray(args)) {
    return args as Record<string, any>;
  }
  if (typeof args === "string") {
    try {
      const parsed = JSON.parse(args);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, any>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

export const geminiRouter = Router();

geminiRouter.post("/advice", async (req: Request, res: Response) => {
  try {
    const stream = asSafeString(req.body?.stream);
    const average = req.body?.average;
    const target = req.body?.target;
    const lang = asSafeString(req.body?.lang, "fr");
    const targetLang = getLanguageName(lang);
    const locale = getLocale(lang);

    const now = new Date();
    const timeStr = now.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
    const dateStr = now.toLocaleDateString(locale, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    const prompt = `En tant qu'expert du Bac en Algérie, donne des conseils personnalisés à un étudiant de la filière ${stream}. 
  Date actuelle : ${dateStr}, Heure : ${timeStr}.
  Sa moyenne actuelle est de ${average}/20 et son objectif est de ${target}/20. 
  Propose une stratégie de révision globale, les matières à prioriser et comment atteindre son objectif. 
  Réponds en ${targetLang} de manière motivante et structurée.`;

    const ai = getAi();
    const interaction = await ai.interactions.create({
      model: MODEL,
      input: prompt,
      store: false,
    });

    res.json({ text: interaction.output_text ?? "" });
  } catch (error) {
    handleError(res, error, "generateStudyAdvice");
  }
});

geminiRouter.post("/chat", async (req: Request, res: Response) => {
  try {
    const message = asSafeString(req.body?.message).trim();
    if (!message) {
      res.status(400).json({ error: "Message is required." });
      return;
    }

    const userProfile = req.body?.userProfile && typeof req.body.userProfile === "object"
      ? req.body.userProfile
      : {};
    const chatHistory = asArray<{ role?: string; parts?: { text?: string }[] }>(req.body?.chatHistory);

    const lang = asSafeString(userProfile.language, "fr");
    const locale = getLocale(lang);

    const now = new Date();
    const timeStr = now.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
    const dateStr = now.toLocaleDateString(locale, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    const systemInstruction = `Tu es "DzBac AI", un assistant pédagogique expert pour les étudiants du Bac en Algérie. 
  Ton but est d'aider l'étudiant à réussir son Bac avec la meilleure mention possible.
  Profil de l'étudiant: Filière ${userProfile.stream ?? ""}, Moyenne actuelle ${userProfile.currentAverage ?? ""}, Objectif ${userProfile.targetGrade ?? ""}.
  
  MÉMOIRE DU SYSTÈME (CONTEXTE TEMPS RÉEL) :
  - Date d'aujourd'hui : ${dateStr}
  - Heure actuelle : ${timeStr}
  - Localisation : Algérie (Cloud DZ)
  
  FONCTIONNALITÉS SPÉCIALES (AJOUT AU TABLEAU DE BORD / CALENDRIER) :
  Tu peux exécuter des outils pour ajouter directement des tâches et des sessions pour l'utilisateur.
  Si l'utilisateur demande d'ajouter une tâche ou une session de révision, SUIS CE PROCESSUS ÉTAPE PAR ÉTAPE :
  1. Identifie les informations manquantes. 
  Pour une tâche, il faut: Titre, Matière, Date d'échéance (YYYY-MM-DD), Priorité (high/medium/low), Temps estimé en minutes.
  Pour une session: Titre, Matière, Date (YYYY-MM-DD), Heure de début (HH:mm), Durée en minutes, Brève description.
  2. Si des informations manquent, POSE DES QUESTIONS à l'utilisateur pour les obtenir (par exemple, "Pour quelle matière voulez-vous cette tâche ? et pour quelle date ?").
  3. Une fois que TU AS TOUTES LES INFORMATIONS, utilise l'appel de fonction approprié (addTaskToDashboard ou addScheduledSession). Ne liste pas les étapes, appelle juste la fonction.

  IMPORTANT : Tu maîtrises toutes les langues du monde. 
  Tu dois répondre dans la langue utilisée par l'étudiant (Français, Arabe classique, Anglais, Espagnol, etc.).
  Tu ES PARTICULIÈREMENT encouragé à comprendre et à utiliser le DARIJA ALGÉRIEN (arabe dialectal algérien) si l'étudiant l'utilise, pour créer une relation de proximité et de confiance (ex: "Saha", "Besah", "Khoya/Khti", "Bon courage kima nqolo").
  
  Sois toujours encourageant, précis et utilise des termes familiers aux étudiants algériens (ex: "filière", "mention", "coefficient", "rattrapage").
  Si l'étudiant pose une question pédagogique complexe, assure-toi que l'explication reste claire et académiquement rigoureuse, même si tu utilises un ton amical.`;

    const tools = [
      {
        type: "function" as const,
        name: "addTaskToDashboard",
        description: "Ajoute une tâche directement dans le tableau de bord (dashboard) de l'utilisateur.",
        parameters: {
          type: "object",
          properties: {
            title: { type: "string", description: "Titre de la tâche (ex: Faire exercice 4)" },
            subject: { type: "string", description: "Nom de la matière" },
            dueDate: { type: "string", description: "Date d'échéance au format YYYY-MM-DD" },
            priority: { type: "string", description: "Niveau de priorité: 'high', 'medium', 'low'" },
            estimatedTime: { type: "number", description: "Temps estimé en minutes (ex: 60)" },
          },
          required: ["title", "subject", "dueDate", "priority", "estimatedTime"],
        },
      },
      {
        type: "function" as const,
        name: "addScheduledSession",
        description: "Ajoute une session d'étude directement dans le calendrier (calendar) de l'utilisateur.",
        parameters: {
          type: "object",
          properties: {
            title: { type: "string", description: "Titre de la session (ex: مراجعة الرياضيات - الدوال)" },
            subjectId: { type: "string", description: "Nom de la matière" },
            date: { type: "string", description: "Date de la session au format YYYY-MM-DD" },
            startTime: { type: "string", description: "Heure de début au format HH:mm" },
            duration: { type: "number", description: "Durée en minutes" },
            description: { type: "string", description: "Description de ce qui sera révisé" },
          },
          required: ["title", "subjectId", "date", "startTime", "duration", "description"],
        },
      },
    ];

    const inputSteps: any[] = [];
    for (const h of chatHistory) {
      const text = asArray<{ text?: string }>(h?.parts)
        .map((p) => asSafeString(p?.text))
        .join("\n")
        .trim();
      if (!text) continue;
      inputSteps.push({
        type: h?.role === "model" ? "model_output" : "user_input",
        content: [{ type: "text", text }],
      });
    }
    inputSteps.push({
      type: "user_input",
      content: [{ type: "text", text: message }],
    });

    const ai = getAi();
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction: systemInstruction,
      input: inputSteps,
      tools,
      store: false,
    });

    const functionCalls = (interaction.steps ?? [])
      .filter(
        (step): step is Extract<typeof step, { type: "function_call" }> =>
          step.type === "function_call"
      )
      .map((step) => ({
        name: step.name,
        args: parseFunctionArgs(step.arguments),
      }));

    res.json({
      text: interaction.output_text ?? "",
      functionCalls,
    });
  } catch (error) {
    handleError(res, error, "chatWithAI");
  }
});

geminiRouter.post("/analyze-performance", async (req: Request, res: Response) => {
  try {
    const userProfile = req.body?.userProfile && typeof req.body.userProfile === "object"
      ? req.body.userProfile
      : {};
    const progress = asArray<{ subjectId?: string; progress?: number }>(req.body?.progress);
    const lang = asSafeString(userProfile.language, "fr");
    const targetLang = getLanguageName(lang);

    const progressText = progress.map((p) => `${p.subjectId}: ${p.progress}%`).join(", ");
    const gradesText =
      userProfile.currentGrades && typeof userProfile.currentGrades === "object"
        ? Object.entries(userProfile.currentGrades)
            .map(([s, g]) => `${s}: ${g}/20`)
            .join(", ")
        : "Aucune note saisie";

    const prompt = `En tant qu'expert du Bac en Algérie, analyse les performances de cet étudiant :
  Filière : ${userProfile.stream ?? ""}
  Moyenne actuelle : ${userProfile.currentAverage ?? ""}/20
  Objectif : ${userProfile.targetGrade ?? ""}/20
  Notes réelles par matière : ${gradesText}
  Progression par matière (activités) : ${progressText}
  
  Donne une analyse détaillée des points forts et des points faibles. 
  Suggère des axes d'amélioration concrets et personnalisés pour atteindre l'objectif de ${userProfile.targetGrade ?? ""}/20.
  Réponds en ${targetLang} de manière structurée avec des conseils spécifiques au programme algérien.`;

    const ai = getAi();
    const interaction = await ai.interactions.create({
      model: MODEL,
      input: prompt,
      store: false,
    });

    res.json({ text: interaction.output_text ?? "" });
  } catch (error) {
    handleError(res, error, "analyzePerformance");
  }
});

geminiRouter.post("/flashcards", async (req: Request, res: Response) => {
  try {
    const topic = asSafeString(req.body?.topic).trim();
    if (!topic) {
      res.status(400).json({ error: "Topic is required." });
      return;
    }
    const stream = asSafeString(req.body?.stream);
    const lang = asSafeString(req.body?.lang, "fr");
    const context = asSafeString(req.body?.context);
    const targetLang = getLanguageName(lang);
    const contextPrompt = context
      ? `\n\nUtilise également ce contexte textuel fourni par l'utilisateur pour générer les cartes :\n"${context}"`
      : "";

    const prompt = `Génère 5 flashcards modernes et efficaces pour un étudiant du Bac en Algérie (filière ${stream}) sur le sujet suivant : "${topic}".${contextPrompt}
  Si un fichier (image, PDF ou vidéo) est joint, utilise-le comme source d'information principale pour extraire les questions et réponses.
  Chaque flashcard doit avoir une question claire au recto et une réponse concise et précise au verso.
  Le format doit être :
  Q: [Question]
  R: [Réponse]
  ---
  Q: [Question]
  R: [Réponse]
  ...
  Réponds en ${targetLang}.
  Adapte le contenu au programme officiel algérien.`;

    const fileBlock = getFileContentBlock(req.body?.fileData);
    const input = fileBlock ? [fileBlock, { type: "text" as const, text: prompt }] : prompt;

    const ai = getAi();
    const interaction = await ai.interactions.create({
      model: MODEL,
      input,
      store: false,
    });

    res.json({ text: interaction.output_text ?? "" });
  } catch (error) {
    handleError(res, error, "generateFlashcards");
  }
});

geminiRouter.post("/summary", async (req: Request, res: Response) => {
  try {
    const topic = asSafeString(req.body?.topic).trim();
    if (!topic) {
      res.status(400).json({ error: "Topic is required." });
      return;
    }
    const stream = asSafeString(req.body?.stream);
    const lang = asSafeString(req.body?.lang, "fr");
    const context = asSafeString(req.body?.context);
    const targetLang = getLanguageName(lang);
    const contextPrompt = context
      ? `\n\nUtilise également ce contexte textuel fourni par l'utilisateur pour créer le résumé :\n"${context}"`
      : "";

    const prompt = `Crée un résumé moderne, visuel et structuré pour un étudiant du Bac en Algérie (filière ${stream}) sur le sujet : "${topic}".${contextPrompt}
  Si un fichier (image, PDF ou vidéo) est joint, analyse-le attentivement pour en extraire les points clés.
  Le résumé doit inclure :
  1. Les concepts clés à retenir absolument.
  2. Les formules ou dates importantes (selon la matière).
  3. Une astuce de mémorisation ou un conseil d'examen.
  4. Les erreurs fréquentes à éviter.
  Réponds en ${targetLang}.
  Utilise un ton motivant et un formatage clair (Markdown).`;

    const fileBlock = getFileContentBlock(req.body?.fileData);
    const input = fileBlock ? [fileBlock, { type: "text" as const, text: prompt }] : prompt;

    const ai = getAi();
    const interaction = await ai.interactions.create({
      model: MODEL,
      input,
      store: false,
    });

    res.json({ text: interaction.output_text ?? "" });
  } catch (error) {
    handleError(res, error, "generateModernSummary");
  }
});

geminiRouter.post("/study-schedule", async (req: Request, res: Response) => {
  try {
    const tasks = asArray<any>(req.body?.tasks);
    const goals = asArray<any>(req.body?.goals);
    const userProfile = req.body?.userProfile && typeof req.body.userProfile === "object"
      ? req.body.userProfile
      : {};
    const progress = asArray<any>(req.body?.progress);

    const today = new Date().toISOString().split("T")[0];
    const weakSubjects = asArray<string>(userProfile.aiAnalysis?.weaknesses);
    const strengths = asArray<string>(userProfile.aiAnalysis?.strengths);
    const currentGrades =
      userProfile.currentGrades && typeof userProfile.currentGrades === "object"
        ? userProfile.currentGrades
        : {};

    const prompt = `Tu es un expert en planification d'études pour le Bac en Algérie.
  Profil de l'étudiant : Filière ${userProfile.stream ?? ""}, Objectif : ${userProfile.targetGrade ?? ""}/20.
  Matières faibles (selon l'IA) : ${weakSubjects.join(", ")}.
  Matières fortes (selon l'IA) : ${strengths.join(", ")}.
  Notes réelles (moyennes) : ${JSON.stringify(currentGrades)}
  Progression actuelle (activités) : ${JSON.stringify(
    progress.map((p) => ({ subject: p.subjectId, progress: p.progress }))
  )}
  Tâches actuelles : ${JSON.stringify(
    tasks.map((t) => ({ title: t.title, subject: t.subject, deadline: t.dueDate }))
  )}
  Objectifs : ${JSON.stringify(
    goals.map((g) => ({ title: g.title, target: g.targetValue, unit: g.unit }))
  )}
  
  Génère un planning de révision intelligent pour les 7 prochains jours à partir d'aujourd'hui (${today}).
  
  IMPORTANT : TOUS les textes (titres, descriptions, matières) DOIVENT être en ARABE (langue arabe classique).
  
  RÈGLES DE PLANIFICATION :
  1. Alloue PLUS de temps (sessions plus longues ou plus fréquentes) aux matières faibles.
  2. Répartis les sessions de manière équilibrée sur la journée en respectant ces créneaux :
     - MATIN : de 08:00 à 12:00
     - APRÈS-MIDI : de 13:30 à 17:30
     - SOIR : de 19:00 à 22:30
  3. Priorise les tâches dont la deadline est proche.
  4. Pour chaque session, identifie des LEÇONS et CHAPITRES réels du programme officiel Algérien (ex: المتتاليات، الأعداد المركبة، الميكانيك، إلخ) correspondant à la filière "${userProfile.stream ?? ""}".
  5. Inclus des sessions de rappel pour les matières fortes.
  6. Adapte la difficulté des sessions en fonction de la progression.
  
  Assure-toi que les dates sont au format YYYY-MM-DD et commencent à partir de ${today}. Les heures (startTime) doivent être réalistes (entre 08:00 et 22:30) et ne pas se chevaucher.`;

    const ai = getAi();
    const interaction = await ai.interactions.create({
      model: MODEL,
      input: prompt,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: {
                type: "string",
                description: "Nom de la session en arabe (ex: مراجعة الرياضيات - المتتاليات العددية)",
              },
              date: {
                type: "string",
                description: "Date au format YYYY-MM-DD",
              },
              startTime: {
                type: "string",
                description: "Heure de début au format HH:mm",
              },
              duration: {
                type: "number",
                description: "Durée en minutes",
              },
              description: {
                type: "string",
                description: "Description précise en arabe incluant le chapitre spécifique du programme algérien",
              },
              subjectId: {
                type: "string",
                description: "Nom de la matière en arabe",
              },
            },
            required: ["title", "date", "startTime", "duration", "description", "subjectId"],
          },
        },
      },
    });

    const rawText = (interaction.output_text ?? "[]")
      .replace(/```json/g, "")
      .replace(/```/g, "")
      .trim();
    const sessions = JSON.parse(rawText || "[]");
    res.json({ sessions: Array.isArray(sessions) ? sessions : [] });
  } catch (error) {
    handleError(res, error, "generateStudySchedule");
  }
});

geminiRouter.post("/daily-report", async (req: Request, res: Response) => {
  try {
    const userProfile = req.body?.userProfile && typeof req.body.userProfile === "object"
      ? req.body.userProfile
      : {};
    const activities = asArray<{ title?: string; subject?: string; timestamp?: string }>(
      req.body?.activities
    );
    const lang = asSafeString(req.body?.lang, "fr");
    const targetLang = getLanguageName(lang);

    const activitiesText = activities
      .map((a) => `- ${a.title} (${a.subject}) à ${new Date(a.timestamp || Date.now()).toLocaleTimeString()}`)
      .join("\n");

    const prompt = `En tant qu'assistant "DzBac AI", génère un rapport quotidien motivant et analytique pour cet étudiant du Bac en Algérie.
  Profil : Filière ${userProfile.stream ?? ""}, Objectif ${userProfile.targetGrade ?? ""}/20.
  
  Activités du jour :
  ${activitiesText || "Aucune activité enregistrée aujourd'hui."}
  
  Le rapport doit :
  1. Résumer ce qui a été accompli aujourd'hui.
  2. Calculer le temps total estimé (si applicable).
  3. Donner un score de productivité sur 10.
  4. Offrir un conseil spécifique pour demain basé sur ces activités.
  5. Finir par une citation motivante en rapport avec les efforts fournis.
  
  Réponds en ${targetLang} de manière structurée et chaleureuse. Utilise le format Markdown.`;

    const ai = getAi();
    const interaction = await ai.interactions.create({
      model: MODEL,
      input: prompt,
      store: false,
    });

    res.json({ text: interaction.output_text ?? "" });
  } catch (error) {
    handleError(res, error, "generateDailyReport");
  }
});
