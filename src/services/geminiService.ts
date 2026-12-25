import { translate } from '../utils/i18n';
import { db } from "../firebase";
import { collection, addDoc } from "firebase/firestore";

async function postGemini<T = any>(endpoint: string, payload: Record<string, any>): Promise<T> {
  const response = await fetch(`/api/gemini/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || `Gemini API request failed (${response.status})`);
  }
  return data as T;
}

export const generateStudyAdvice = async (stream: string, average: number, target: number, lang: string = 'fr') => {
  try {
    const data = await postGemini<{ text: string }>('advice', { stream, average, target, lang });
    return data.text;
  } catch (error) {
    console.error("Error generating study advice:", error);
    return translate(lang, "عذراً، لم أتمكن من إنشاء النصائح في الوقت الحالي. حاول مرة أخرى لاحقاً!", "Désolé, je n'ai pas pu générer de conseils pour le moment. Réessaie plus tard !");
  }
};

export const chatWithAI = async (message: string, userProfile: any, chatHistory: { role: string, parts: { text: string }[] }[]) => {
  const lang = userProfile.language || 'fr';

  try {
    const data = await postGemini<{ text: string; functionCalls?: { name: string; args: any }[] }>('chat', {
      message,
      userProfile: {
        stream: userProfile.stream,
        currentAverage: userProfile.currentAverage,
        targetGrade: userProfile.targetGrade,
        language: lang,
      },
      chatHistory,
    });

    if (data.functionCalls && data.functionCalls.length > 0) {
      const successMessages: string[] = [];

      for (const call of data.functionCalls) {
        if (call.name === "addTaskToDashboard") {
          const args = call.args as any;
          await addDoc(collection(db, 'tasks'), {
            title: args.title,
            subject: args.subject,
            dueDate: args.dueDate,
            priority: args.priority,
            estimatedTime: args.estimatedTime,
            completed: false,
            uid: userProfile.uid,
            createdAt: new Date().toISOString()
          });
          successMessages.push(translate(lang, `تم إضافة المهمة "${args.title}" بنجاح إلى مهامك!`, `Tâche "${args.title}" ajoutée avec succès !`));
        } else if (call.name === "addScheduledSession") {
          const args = call.args as any;
          await addDoc(collection(db, 'scheduledSessions'), {
            title: args.title,
            subjectId: args.subjectId,
            date: args.date,
            startTime: args.startTime,
            duration: args.duration,
            description: args.description,
            completed: false,
            uid: userProfile.uid,
            createdAt: new Date().toISOString()
          });
          successMessages.push(translate(lang, `تم إضافة الحصة "${args.title}" بنجاح إلى التقويم الخاص بك!`, `Session "${args.title}" ajoutée avec succès au calendrier !`));
        }
      }

      const text = data.text || "";
      return text + (text ? "\n\n" : "") + successMessages.join("\n");
    }

    return data.text;
  } catch (error) {
    console.error("Error in AI chat:", error);
    return lang === 'ar' ? "عذراً، واجهت مشكلة تقنية صغيرة. هل يمكنك إعادة صياغة سؤالك؟" : "Oups, j'ai eu un petit problème technique. Peux-tu reformuler ta question ?";
  }
};

export const analyzePerformance = async (userProfile: any, progress: any[]) => {
  const lang = userProfile.language || 'fr';

  try {
    const data = await postGemini<{ text: string }>('analyze-performance', {
      userProfile: {
        stream: userProfile.stream,
        currentAverage: userProfile.currentAverage,
        targetGrade: userProfile.targetGrade,
        currentGrades: userProfile.currentGrades,
        language: lang,
      },
      progress,
    });
    return data.text;
  } catch (error) {
    console.error("Error analyzing performance:", error);
    return translate(lang, "خطأ أثناء تحليل الأداء.", "Erreur lors de l'analyse des performances.");
  }
};

export const generateFlashcards = async (topic: string, stream: string, lang: string = 'fr', context: string = '', fileData?: { mimeType: string, data: string }) => {
  try {
    const data = await postGemini<{ text: string }>('flashcards', {
      topic,
      stream,
      lang,
      context,
      fileData,
    });
    return data.text;
  } catch (error) {
    console.error("Error generating flashcards:", error);
    return translate(lang, "خطأ أثناء إنشاء بطاقات المراجعة.", "Erreur lors de la génération des flashcards.");
  }
};

export const generateModernSummary = async (topic: string, stream: string, lang: string = 'fr', context: string = '', fileData?: { mimeType: string, data: string }) => {
  try {
    const data = await postGemini<{ text: string }>('summary', {
      topic,
      stream,
      lang,
      context,
      fileData,
    });
    return data.text;
  } catch (error) {
    console.error("Error generating summary:", error);
    return translate(lang, "خطأ أثناء إنشاء الملخص.", "Erreur lors de la génération du résumé.");
  }
};

export const generateStudySchedule = async (tasks: any[], goals: any[], userProfile: any, progress: any[] = []) => {
  try {
    const data = await postGemini<{ sessions: any[] }>('study-schedule', {
      tasks,
      goals,
      userProfile: {
        stream: userProfile.stream,
        targetGrade: userProfile.targetGrade,
        aiAnalysis: userProfile.aiAnalysis,
        currentGrades: userProfile.currentGrades,
        language: userProfile.language,
      },
      progress,
    });
    return Array.isArray(data.sessions) ? data.sessions : [];
  } catch (error) {
    console.error("Error generating study schedule:", error);
    return [];
  }
};

export const generateDailyReport = async (userProfile: any, activities: any[], lang: string = 'fr') => {
  try {
    const data = await postGemini<{ text: string }>('daily-report', {
      userProfile: {
        stream: userProfile.stream,
        targetGrade: userProfile.targetGrade,
      },
      activities,
      lang,
    });
    return data.text;
  } catch (error) {
    console.error("Error generating daily report:", error);
    return translate(lang, "خطأ أثناء إنشاء التقرير اليومي.", "Erreur lors de la génération du rapport quotidien.");
  }
};
