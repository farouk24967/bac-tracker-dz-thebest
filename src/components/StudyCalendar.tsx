import { translate } from '../utils/i18n';
import React, { useState, useEffect } from 'react';
import { 
  Calendar as CalendarIcon, 
  Sparkles, 
  Clock, 
  BookOpen, 
  Loader2, 
  Trash2, 
  CheckCircle2, 
  ChevronRight, 
  ChevronLeft,
  Edit2,
  Plus,
  ExternalLink,
  Calendar as CalendarIconLucide,
  Sun,
  CloudSun,
  Moon,
  Filter,
  Download
} from 'lucide-react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc,
  orderBy,
  Timestamp,
  deleteField
} from 'firebase/firestore';
import { 
  db,
  getAccessToken,
  subscribeAccessToken,
  connectGoogleCalendar,
  clearAccessToken,
} from '../firebase';
import { ScheduledSession, UserProfile, Language, Task, StudyGoal } from '../types';
import { translations } from '../translations';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { handleFirestoreError, OperationType } from '../lib/firestoreUtils';
import { generateStudySchedule } from '../services/geminiService';
import {
  fetchCalendarEvents,
  createCalendarEvent,
  updateCalendarEvent,
  deleteCalendarEvent,
  eventToSessionDraft,
  GoogleCalendarEvent,
  CalendarAuthError,
  safeExternalUrl,
} from '../services/googleCalendarService';
import { GoogleCalendarModal, PendingCalendarAction } from './GoogleCalendarModal';
import { format, addDays, startOfWeek, endOfWeek, eachDayOfInterval, isSameDay, addWeeks, subWeeks, subDays, endOfDay, startOfDay } from 'date-fns';
import { fr, arDZ, enUS, es } from 'date-fns/locale';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

interface StudyCalendarProps {
  userProfile: UserProfile;
}

const getSubjectColor = (subject: string = '') => {
  const s = subject.toLowerCase();
  if (s.includes('math') || s.includes('رياضيات')) return { bg: 'bg-primary-50', border: 'border-primary-100', text: 'text-primary-700', marker: 'bg-primary-500' };
  if (s.includes('physique') || s.includes('فيزياء') || s.includes('تكنولوجيا')) return { bg: 'bg-sky-50', border: 'border-sky-100', text: 'text-sky-700', marker: 'bg-sky-500' };
  if (s.includes('science') || s.includes('علوم الطبيعة') || s.includes('علوم طبيعية')) return { bg: 'bg-emerald-50', border: 'border-emerald-100', text: 'text-emerald-700', marker: 'bg-emerald-500' };
  if (s.includes('philo') || s.includes('فلسفة')) return { bg: 'bg-purple-50', border: 'border-purple-100', text: 'text-purple-700', marker: 'bg-purple-500' };
  if (s.includes('arabe') || s.includes('العربية') || s.includes('الأدب العربي')) return { bg: 'bg-amber-50', border: 'border-amber-100', text: 'text-amber-700', marker: 'bg-amber-500' };
  if (s.includes('français') || s.includes('الفرنسية')) return { bg: 'bg-rose-50', border: 'border-rose-100', text: 'text-rose-700', marker: 'bg-rose-500' };
  if (s.includes('anglais') || s.includes('english') || s.includes('الإنجليزية')) return { bg: 'bg-pink-50', border: 'border-pink-100', text: 'text-pink-700', marker: 'bg-pink-500' };
  if (s.includes('hist') || s.includes('geo') || s.includes('تاريخ') || s.includes('جغرافيا') || s.includes('اجتماعيات')) return { bg: 'bg-orange-50', border: 'border-orange-100', text: 'text-orange-700', marker: 'bg-orange-500' };
  if (s.includes('islam') || s.includes('شريعة') || s.includes('إسلامية') || s.includes('علوم شرعية')) return { bg: 'bg-teal-50', border: 'border-teal-100', text: 'text-teal-700', marker: 'bg-teal-500' };
  if (s.includes('compt') || s.includes('محاسبة') || s.includes('تسيير') || s.includes('قانون') || s.includes('اقتصاد')) return { bg: 'bg-violet-50', border: 'border-violet-100', text: 'text-violet-700', marker: 'bg-violet-500' };
  if (s.includes('طريقة') || s.includes('طرائق') || s.includes('تقني')) return { bg: 'bg-lime-50', border: 'border-lime-100', text: 'text-lime-700', marker: 'bg-lime-500' };
  return { bg: 'bg-slate-50', border: 'border-slate-100', text: 'text-slate-700', marker: 'bg-slate-500' };
};

export const StudyCalendar: React.FC<StudyCalendarProps> = ({ userProfile }) => {
  const [sessions, setSessions] = useState<ScheduledSession[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [goals, setGoals] = useState<StudyGoal[]>([]);
  const [progress, setProgress] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState<'week' | 'day'>('week');
  const [selectedTimeFilter, setSelectedTimeFilter] = useState<'all' | 'morning' | 'afternoon' | 'evening'>('all');
  const [showForm, setShowForm] = useState(false);
  const [editingSession, setEditingSession] = useState<ScheduledSession | null>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(() => getAccessToken());
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [isLoadingGoogleEvents, setIsLoadingGoogleEvents] = useState(false);
  const [isMutatingGoogle, setIsMutatingGoogle] = useState(false);
  const [googleEvents, setGoogleEvents] = useState<GoogleCalendarEvent[]>([]);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [googleNeedsReconnect, setGoogleNeedsReconnect] = useState(false);
  const [calendarBanner, setCalendarBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [sessionToDelete, setSessionToDelete] = useState<ScheduledSession | null>(null);
  const [sessionToUpdateOnGoogle, setSessionToUpdateOnGoogle] = useState<ScheduledSession | null>(null);
  
  const [manualSession, setManualSession] = useState({
    title: '',
    date: format(new Date(), 'yyyy-MM-dd'),
    startTime: '08:00',
    duration: 60,
    description: '',
    subjectId: ''
  });

  const lang: Language = userProfile.language || 'fr';
  const t = translations[lang];
  
  const locales = { fr, ar: arDZ, en: enUS, es };
  const currentLocale = locales[lang] || fr;

  useEffect(() => {
    const sessionsPath = 'scheduledSessions';
    const qSessions = query(
      collection(db, sessionsPath),
      where('uid', '==', userProfile.uid),
      orderBy('date', 'asc')
    );

    const tasksPath = 'tasks';
    const qTasks = query(
      collection(db, tasksPath),
      where('uid', '==', userProfile.uid)
    );

    const goalsPath = 'studyGoals';
    const qGoals = query(
      collection(db, goalsPath),
      where('uid', '==', userProfile.uid)
    );

    const progressPath = 'subjectProgress';
    const qProgress = query(
      collection(db, progressPath),
      where('uid', '==', userProfile.uid)
    );

    const unsubSessions = onSnapshot(qSessions, (snapshot) => {
      setSessions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ScheduledSession)));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, sessionsPath);
    });

    const unsubTasks = onSnapshot(qTasks, (snapshot) => {
      setTasks(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Task)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, tasksPath);
    });

    const unsubGoals = onSnapshot(qGoals, (snapshot) => {
      setGoals(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as StudyGoal)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, goalsPath);
    });

    const unsubProgress = onSnapshot(qProgress, (snapshot) => {
      setProgress(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, progressPath);
    });

    return () => {
      unsubSessions();
      unsubTasks();
      unsubGoals();
      unsubProgress();
    };
  }, [userProfile.uid]);

  const handleGenerateSchedule = async () => {
    setIsGenerating(true);
    try {
      const newSessions = await generateStudySchedule(tasks, goals, userProfile, progress);
      
      // Save to Firestore
      for (const session of newSessions) {
        await addDoc(collection(db, 'scheduledSessions'), {
          ...session,
          uid: userProfile.uid,
          completed: false,
          createdAt: new Date().toISOString()
        });
      }
      setShowForm(false);
    } catch (error) {
      console.error("Error generating schedule:", error);
    } finally {
      setIsGenerating(false);
    }
  };

  const toggleSessionComplete = async (session: ScheduledSession) => {
    const newStatus = !session.completed;
    const path = 'scheduledSessions';
    try {
      await updateDoc(doc(db, path, session.id), {
        completed: newStatus
      });

      if (newStatus) {
        const today = new Date().toISOString().split('T')[0];
        const pointsEarned = 25;

        // Update user points
        const userRef = doc(db, 'users', userProfile.uid);
        await updateDoc(userRef, {
          points: userProfile.points + pointsEarned
        });

        // Log activity
        await addDoc(collection(db, 'activityLog'), {
          uid: userProfile.uid,
          type: 'calendar_session',
          title: `Session terminée : ${session.title}`,
          subject: session.subjectId || 'Général',
          timestamp: new Date().toISOString(),
          date: today,
          xpEarned: pointsEarned + (userProfile.lastActivityDate !== today ? 50 : 0)
        });

        // Add to studySessions so it shows in the dashboard graph
        await addDoc(collection(db, 'studySessions'), {
          uid: userProfile.uid,
          duration: session.duration * 60, // convert minutes to seconds
          date: today,
          createdAt: new Date().toISOString(),
          source: 'calendar'
        });

        // Notification
        await addDoc(collection(db, 'notifications'), {
          uid: userProfile.uid,
          title: "Session terminée 🎉",
          message: translate(lang, `لقد ربحت ${pointsEarned} نقطة!`, `Tu as gagné ${pointsEarned} points !`),
          type: 'success',
          read: false,
          createdAt: new Date().toISOString()
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  useEffect(() => {
    const unsubscribe = subscribeAccessToken((token) => {
      setGoogleToken(token);
      if (!token) {
        setGoogleEvents([]);
      }
    });
    return unsubscribe;
  }, []);

  const showBanner = (type: 'success' | 'error', message: string) => {
    setCalendarBanner({ type, message });
    setTimeout(() => {
      setCalendarBanner((prev) => (prev?.message === message ? null : prev));
    }, 5000);
  };

  const getPeriodRange = () => {
    const rangeStart = view === 'week'
      ? startOfDay(startOfWeek(currentDate, { weekStartsOn: 0 }))
      : startOfDay(currentDate);
    const rangeEnd = view === 'week'
      ? endOfDay(endOfWeek(currentDate, { weekStartsOn: 0 }))
      : endOfDay(currentDate);
    return { rangeStart, rangeEnd };
  };

  const loadGoogleEvents = async (tokenOverride?: string | null) => {
    const activeToken = tokenOverride ?? googleToken;
    if (!activeToken) return;
    setIsLoadingGoogleEvents(true);
    setGoogleError(null);
    setGoogleNeedsReconnect(false);
    try {
      const { rangeStart, rangeEnd } = getPeriodRange();
      const fetched = await fetchCalendarEvents(activeToken, rangeStart, rangeEnd);
      setGoogleEvents(fetched);
    } catch (err: any) {
      if (err instanceof CalendarAuthError) {
        clearAccessToken();
        setGoogleNeedsReconnect(true);
        setGoogleError(err.message);
      } else {
        setGoogleError(err?.message || 'Impossible de charger les événements Google Calendar.');
      }
    } finally {
      setIsLoadingGoogleEvents(false);
    }
  };

  useEffect(() => {
    if (googleToken) {
      loadGoogleEvents(googleToken);
    }
  }, [googleToken, currentDate, view]);

  const handleConnectGoogle = async () => {
    setIsConnectingGoogle(true);
    setGoogleError(null);
    try {
      const token = await connectGoogleCalendar();
      setGoogleNeedsReconnect(false);
      await loadGoogleEvents(token);
      showBanner('success', translate(lang, 'تم ربط Google Calendar بنجاح.', 'Google Calendar connecté avec succès.'));
    } catch (err: any) {
      console.error('Google Calendar connect error:', err);
      setGoogleError(
        translate(
          lang,
          'تعذر الاتصال. يرجى السماح بالنوافذ المنبثقة والمحاولة مجدداً.',
          'La connexion a été annulée ou bloquée. Autorise les fenêtres pop-up et réessaie.'
        )
      );
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  const handleDisconnectGoogle = () => {
    clearAccessToken();
    setGoogleEvents([]);
    setGoogleError(null);
    setGoogleNeedsReconnect(false);
    showBanner('success', translate(lang, 'تم فصل Google Calendar.', 'Google Calendar déconnecté.'));
  };

  const handleExecuteCalendarAction = async (action: PendingCalendarAction) => {
    if (!googleToken) {
      setGoogleNeedsReconnect(true);
      setShowGoogleModal(true);
      return;
    }

    setIsMutatingGoogle(true);
    setGoogleError(null);
    try {
      if (action.type === 'sync-all') {
        let count = 0;
        for (const s of action.sessions) {
          const created = await createCalendarEvent(googleToken, s);
          await updateDoc(doc(db, 'scheduledSessions', s.id), {
            googleEventId: created.id,
            googleEventLink: safeExternalUrl(created.htmlLink) || '',
          });
          count++;
        }
        await loadGoogleEvents(googleToken);
        showBanner(
          'success',
          translate(
            lang,
            `تمت مزامنة ${count} حصة مع Google Calendar.`,
            `${count} session(s) ajoutée(s) à Google Calendar.`
          )
        );
      } else if (action.type === 'sync-one') {
        const { session, isUpdate } = action;
        if (isUpdate && session.googleEventId) {
          const updated = await updateCalendarEvent(googleToken, session.googleEventId, session);
          await updateDoc(doc(db, 'scheduledSessions', session.id), {
            googleEventLink: safeExternalUrl(updated.htmlLink) || session.googleEventLink || '',
          });
          showBanner('success', translate(lang, 'تم تحديث الحدث في Google Calendar.', 'Événement mis à jour dans Google Calendar.'));
        } else {
          const created = await createCalendarEvent(googleToken, session);
          await updateDoc(doc(db, 'scheduledSessions', session.id), {
            googleEventId: created.id,
            googleEventLink: safeExternalUrl(created.htmlLink) || '',
          });
          showBanner('success', translate(lang, 'تمت إضافة الحصة إلى Google Calendar.', 'Session ajoutée à Google Calendar.'));
        }
        await loadGoogleEvents(googleToken);
      } else if (action.type === 'delete-event') {
        await deleteCalendarEvent(googleToken, action.eventId);
        if (action.linkedSessionId) {
          await updateDoc(doc(db, 'scheduledSessions', action.linkedSessionId), {
            googleEventId: deleteField(),
            googleEventLink: deleteField(),
          });
        } else {
          const matching = sessions.find((s) => s.googleEventId === action.eventId);
          if (matching) {
            await updateDoc(doc(db, 'scheduledSessions', matching.id), {
              googleEventId: deleteField(),
              googleEventLink: deleteField(),
            });
          }
        }
        await loadGoogleEvents(googleToken);
        showBanner('success', translate(lang, 'تم حذف الحدث من Google Calendar.', 'Événement supprimé de Google Calendar.'));
      }
    } catch (err: any) {
      if (err instanceof CalendarAuthError) {
        clearAccessToken();
        setGoogleNeedsReconnect(true);
        setGoogleError(err.message);
      } else {
        setGoogleError(err?.message || 'Erreur lors de la synchronisation Google Calendar.');
        showBanner('error', err?.message || 'Erreur lors de la synchronisation Google Calendar.');
      }
    } finally {
      setIsMutatingGoogle(false);
    }
  };

  const handleImportGoogleEvent = async (event: GoogleCalendarEvent) => {
    try {
      const draft = eventToSessionDraft(event);
      await addDoc(collection(db, 'scheduledSessions'), {
        ...draft,
        uid: userProfile.uid,
        completed: false,
        createdAt: new Date().toISOString(),
      });
      showBanner('success', translate(lang, 'تم استيراد الحدث بنجاح.', 'Événement importé dans ton planning.'));
    } catch (err) {
      console.error('Error importing Google Calendar event:', err);
      showBanner('error', translate(lang, 'تعذر استيراد الحدث.', "Erreur lors de l'importation."));
    }
  };

  const deleteSession = async (session: ScheduledSession) => {
    if (session.googleEventId) {
      setSessionToDelete(session);
      return;
    }
    await deleteDoc(doc(db, 'scheduledSessions', session.id));
  };

  const confirmDeleteSession = async (alsoDeleteGoogle: boolean) => {
    if (!sessionToDelete) return;
    const target = sessionToDelete;
    setSessionToDelete(null);

    if (alsoDeleteGoogle && target.googleEventId) {
      if (!googleToken) {
        setGoogleNeedsReconnect(true);
        setShowGoogleModal(true);
        showBanner(
          'error',
          translate(
            lang,
            'يرجى إعادة الاتصال بـ Google Calendar لحذف الحدث منه.',
            'Reconnecte Google Calendar pour supprimer aussi cet événement.'
          )
        );
        return;
      }
      try {
        await deleteCalendarEvent(googleToken, target.googleEventId);
        await loadGoogleEvents(googleToken);
      } catch (err: any) {
        if (err instanceof CalendarAuthError) {
          clearAccessToken();
          setGoogleNeedsReconnect(true);
          setGoogleError(err.message);
        }
        showBanner('error', err?.message || 'Impossible de supprimer l’événement Google Calendar.');
        return;
      }
    }

    await deleteDoc(doc(db, 'scheduledSessions', target.id));
    showBanner('success', translate(lang, 'تم حذف الحصة.', 'Session supprimée.'));
  };

  const handleAddManualSession = async () => {
    try {
      await addDoc(collection(db, 'scheduledSessions'), {
        ...manualSession,
        uid: userProfile.uid,
        completed: false,
        createdAt: new Date().toISOString()
      });
      setShowForm(false);
      setManualSession({
        title: '',
        date: format(new Date(), 'yyyy-MM-dd'),
        startTime: '08:00',
        duration: 60,
        description: '',
        subjectId: ''
      });
    } catch (error) {
      console.error("Error adding session:", error);
    }
  };

  const exportToPDF = () => {
    const doc = new jsPDF();
    const title = translate(lang, 'برنامج المراجعة - Bac Tracker', 'Planning de Révision - Bac Tracker');
    
    doc.setFontSize(20);
    doc.text(title, 14, 22);
    
    doc.setFontSize(11);
    doc.setTextColor(100);
    const dateText = view === 'week' 
      ? `${format(days[0], 'dd/MM/yyyy')} - ${format(days[6], 'dd/MM/yyyy')}`
      : format(currentDate, 'dd/MM/yyyy');
    doc.text(`Période : ${dateText}`, 14, 30);

    const tableData: any[] = [];
    
    days.forEach(day => {
      const daySessions = sessions
        .filter(s => isSameDay(new Date(s.date), day))
        .sort((a, b) => (a.startTime || '08:00').localeCompare(b.startTime || '08:00'));
        
      if (daySessions.length > 0) {
        daySessions.forEach(session => {
          tableData.push([
            format(day, 'dd/MM/yyyy'),
            session.startTime || '-',
            `${session.duration} min`,
            session.subjectId || '-',
            session.title
          ]);
        });
      }
    });

    (doc as any).autoTable({
      startY: 40,
      head: [['Date', 'Heure', 'Durée', 'Matière', 'Titre de la session']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [79, 70, 229] }, // primary-600
      styles: { font: 'helvetica' }
    });

    doc.save('planning_bac_tracker.pdf');
  };

  const handleUpdateSession = async () => {
    if (!editingSession) return;
    try {
      const { id, ...data } = editingSession;
      await updateDoc(doc(db, 'scheduledSessions', id), data);
      const updatedCopy = { ...editingSession };
      setEditingSession(null);
      if (updatedCopy.googleEventId && googleToken) {
        setSessionToUpdateOnGoogle(updatedCopy);
      }
    } catch (error) {
      console.error("Error updating session:", error);
    }
  };

  const handleConfirmUpdateGoogleEvent = async () => {
    if (!sessionToUpdateOnGoogle?.googleEventId || !googleToken) {
      setSessionToUpdateOnGoogle(null);
      return;
    }
    const target = sessionToUpdateOnGoogle;
    setSessionToUpdateOnGoogle(null);
    await handleExecuteCalendarAction({
      type: 'sync-one',
      session: target,
      isUpdate: true,
    });
  };

  const handleGoogleSync = () => {
    setShowGoogleModal(true);
    if (googleToken) {
      loadGoogleEvents(googleToken);
    }
  };

  const nextPeriod = () => {
    setCurrentDate(prev => view === 'week' ? addWeeks(prev, 1) : addDays(prev, 1));
  };

  const prevPeriod = () => {
    setCurrentDate(prev => view === 'week' ? subWeeks(prev, 1) : subDays(prev, 1));
  };

  const getPeriod = (time: string) => {
    if (!time) return 'morning';
    const hour = parseInt(time.split(':')[0]);
    if (hour < 12) return 'morning';
    if (hour < 18) return 'afternoon';
    return 'evening';
  };

  const days = view === 'week' 
    ? eachDayOfInterval({
        start: startOfWeek(currentDate, { weekStartsOn: 0 }),
        end: endOfWeek(currentDate, { weekStartsOn: 0 })
      })
    : [currentDate];

  return (
    <div className="space-y-6 pb-20">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="bg-primary-600 p-3 rounded-2xl shadow-lg shadow-primary-100">
            <CalendarIcon className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                {translate(lang, "التقويم الذكي", "Calendrier Intelligent")}
              </h2>
              <div className="hidden sm:flex items-center gap-1 bg-slate-100 p-1 rounded-xl ml-2">
                {[
                  { id: 'all', icon: Filter, label: { fr: 'Tout', ar: 'الكل' } },
                  { id: 'morning', icon: Sun, label: { fr: 'Matin', ar: 'صباحاً' } },
                  { id: 'afternoon', icon: CloudSun, label: { fr: 'A-M', ar: 'بعد الظهر' } },
                  { id: 'evening', icon: Moon, label: { fr: 'Soir', ar: 'مساءً' } },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setSelectedTimeFilter(f.id as any)}
                    title={lang === 'ar' ? f.label.ar : f.label.fr}
                    className={cn(
                      "p-1.5 rounded-lg transition-all flex items-center gap-1.5",
                      selectedTimeFilter === f.id 
                        ? "bg-white text-primary-600 shadow-sm" 
                        : "text-slate-400 hover:text-slate-600 hover:bg-white/50"
                    )}
                  >
                    <f.icon className="w-3.5 h-3.5" />
                    {selectedTimeFilter === f.id && (
                      <span className="text-[10px] font-bold pr-1">
                        {lang === 'ar' ? f.label.ar : f.label.fr}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-slate-500 text-sm font-medium">
              {format(currentDate, 'MMMM yyyy', { locale: currentLocale })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-100 shadow-sm mr-2">
            <div className="flex items-center gap-2 px-3 py-2 bg-primary-50 rounded-xl">
              <Clock className="w-4 h-4 text-primary-600" />
              <span className="text-xs font-black text-primary-700">
                {Math.floor(sessions.reduce((acc, s) => acc + (s.duration || 0), 0) / 60)}h 
                {sessions.reduce((acc, s) => acc + (s.duration || 0), 0) % 60}m
              </span>
            </div>
            <button 
              onClick={() => setView('week')}
              className={cn(
                "px-4 py-2 rounded-xl text-xs font-bold transition-all",
                view === 'week' ? "bg-slate-900 text-white" : "text-slate-500 hover:bg-slate-50"
              )}
            >
              {translate(lang, "أسبوع", "Semaine")}
            </button>
            <button 
              onClick={() => setView('day')}
              className={cn(
                "px-4 py-2 rounded-xl text-xs font-bold transition-all",
                view === 'day' ? "bg-slate-900 text-white" : "text-slate-500 hover:bg-slate-50"
              )}
            >
              {translate(lang, "يوم", "Jour")}
            </button>
          </div>

          <button
            onClick={() => setShowForm(true)}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-primary-600 text-white px-5 py-3 rounded-2xl font-bold shadow-xl shadow-primary-100 hover:bg-primary-700 transition-all group text-sm"
          >
            <Plus className="w-4 h-4" />
            {translate(lang, "إضافة حصة", "Ajouter session")}
          </button>

          <button
            onClick={handleGenerateSchedule}
            disabled={isGenerating}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-white text-primary-600 border border-primary-100 px-5 py-3 rounded-2xl font-bold shadow-sm hover:bg-primary-50 transition-all group disabled:opacity-50 text-sm"
          >
            {isGenerating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4 group-hover:rotate-12 transition-transform" />
            )}
            {translate(lang, "توليد ذكي", "Planning IA")}
          </button>

          <button
            onClick={exportToPDF}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-white text-emerald-600 border border-emerald-100 px-5 py-3 rounded-2xl font-bold shadow-sm hover:bg-emerald-50 transition-all group text-sm"
          >
            <Download className="w-4 h-4 group-hover:-translate-y-1 transition-transform" />
            {translate(lang, "تصدير PDF", "Exporter PDF")}
          </button>

          <button
            onClick={handleGoogleSync}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-slate-900 text-white px-5 py-3 rounded-2xl font-bold shadow-xl hover:bg-slate-800 transition-all group text-sm relative"
          >
            {isMutatingGoogle || isLoadingGoogleEvents ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CalendarIconLucide className="w-4 h-4" />
            )}
            <span>Google Calendar</span>
            {googleToken && (
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
            )}
          </button>
        </div>
      </div>

      {calendarBanner && (
        <div
          className={cn(
            'rounded-2xl px-4 py-3 text-xs font-bold border flex items-center justify-between gap-3',
            calendarBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          )}
        >
          <span>{calendarBanner.message}</span>
          <button
            onClick={() => setCalendarBanner(null)}
            className="underline opacity-70 hover:opacity-100"
          >
            OK
          </button>
        </div>
      )}

      {/* Navigation */}
      <div className="flex items-center justify-between bg-white p-4 rounded-[32px] border border-slate-100 shadow-sm">
        <button onClick={prevPeriod} className="p-3 hover:bg-slate-50 rounded-2xl transition-colors">
          <ChevronLeft className="w-5 h-5 text-slate-600" />
        </button>
        <span className="font-bold text-slate-900">
          {view === 'week' 
            ? `${format(days[0], 'd MMM')} - ${format(days[6], 'd MMM yyyy')}`
            : format(currentDate, 'EEEE d MMMM yyyy', { locale: currentLocale })
          }
        </span>
        <button onClick={nextPeriod} className="p-3 hover:bg-slate-50 rounded-2xl transition-colors">
          <ChevronRight className="w-5 h-5 text-slate-600" />
        </button>
      </div>

      {/* Calendar Grid */}
      <div className={cn(
        "grid gap-4",
        view === 'week' ? "grid-cols-1 md:grid-cols-7" : "grid-cols-1"
      )}>
        {days.map((day, idx) => {
          const daySessions = sessions.filter(s => isSameDay(new Date(s.date), day));
          const linkedIds = new Set(sessions.map(s => s.googleEventId).filter(Boolean) as string[]);
          const dayGoogleEvents = googleToken
            ? googleEvents.filter((event) => {
                if (linkedIds.has(event.id)) return false;
                const startVal = event.start?.dateTime || event.start?.date;
                if (!startVal) return false;
                return isSameDay(new Date(startVal), day);
              })
            : [];
          const isToday = isSameDay(day, new Date());

          return (
            <div key={idx} className={cn(
              "flex flex-col min-h-[200px] bg-white rounded-[32px] border transition-all",
              isToday ? "border-primary-200 ring-4 ring-primary-50" : "border-slate-100"
            )}>
              <div className={cn(
                "p-4 text-center border-b border-slate-50",
                isToday && "bg-primary-50/50"
              )}>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">
                  {format(day, 'EEE', { locale: currentLocale })}
                </p>
                <p className={cn(
                  "text-xl font-black",
                  isToday ? "text-primary-600" : "text-slate-900"
                )}>
                  {format(day, 'd')}
                </p>
                {daySessions.length > 0 && (
                  <div className="mt-2 inline-flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-full">
                    <Clock className="w-2.5 h-2.5 text-slate-500" />
                    <span className="text-[10px] font-bold text-slate-600">
                      {Math.floor(daySessions.reduce((acc, s) => acc + (s.duration || 0), 0) / 60)}h 
                      {daySessions.reduce((acc, s) => acc + (s.duration || 0), 0) % 60}m
                    </span>
                  </div>
                )}
              </div>

              <div className="p-3 space-y-4 flex-1 overflow-y-auto max-h-[600px] custom-scrollbar">
                {daySessions.length > 0 ? (
                  (['morning', 'afternoon', 'evening'] as const)
                    .filter(period => selectedTimeFilter === 'all' || selectedTimeFilter === period)
                    .map((period) => {
                      const periodSessions = daySessions
                        .filter(s => getPeriod(s.startTime || '08:00') === period)
                        .sort((a, b) => (a.startTime || '08:00').localeCompare(b.startTime || '08:00'));
                      
                      if (periodSessions.length === 0) return null;

                    const periodLabels = {
                      morning: translate(lang, 'الصباح (08:00 - 12:00)', 'Matin (08:00 - 12:00)'),
                      afternoon: translate(lang, 'المساء (13:30 - 17:30)', 'Après-midi (13:30 - 17:30)'),
                      evening: translate(lang, 'الليل (19:00 - 22:30)', 'Soir (19:00 - 22:30)')
                    };

                    return (
                      <div key={period} className="space-y-2">
                        <div className="flex items-center gap-2 px-2">
                          <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                            {periodLabels[period]}
                          </span>
                          <div className="h-px flex-1 bg-slate-100" />
                        </div>
                        {periodSessions.map((session) => {
                          const colors = getSubjectColor(session.subjectId || session.title);
                          return (
                            <motion.div
                              key={session.id}
                              layout
                              initial={{ opacity: 0, scale: 0.9 }}
                              animate={{ opacity: 1, scale: 1 }}
                              className={cn(
                                "p-4 rounded-3xl border transition-all duration-500 group relative overflow-hidden",
                                session.completed 
                                  ? "bg-gradient-to-br from-emerald-50 to-emerald-100/50 border-emerald-200/50 opacity-80" 
                                  : `${colors.bg} ${colors.border} hover:shadow-lg hover:shadow-primary-50`
                              )}
                            >
                              <div className="flex items-start justify-between gap-2 mb-3">
                                <div className="flex items-center gap-2">
                                  <div className={cn(
                                    "w-2.5 h-2.5 rounded-full shadow-sm animate-pulse",
                                    session.completed ? "bg-emerald-400" : colors.marker
                                  )} />
                                  <span className={cn(
                                    "text-[10px] font-black uppercase tracking-widest",
                                    session.completed ? "text-emerald-500" : "text-slate-400"
                                  )}>
                                    {session.startTime || '08:00'} • {session.duration} min
                                  </span>
                                </div>
                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all">
                                  <button 
                                    onClick={() => setEditingSession(session)}
                                    className="p-1.5 text-slate-300 hover:text-primary-600 hover:bg-white rounded-lg transition-all"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button 
                                    onClick={() => deleteSession(session)}
                                    className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-white rounded-lg transition-all"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                              
                              <div className="mb-2">
                                <div className="flex flex-wrap items-center gap-1 mb-1">
                                  {session.subjectId && !session.title.includes(session.subjectId) && (
                                    <span className={cn(
                                      "text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full inline-block",
                                      session.completed ? "bg-emerald-100 text-emerald-600" : `${colors.marker} text-white opacity-80`
                                    )}>
                                      {session.subjectId}
                                    </span>
                                  )}
                                  {session.googleEventId && (
                                    <span className="text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full inline-flex items-center gap-1 bg-blue-50 text-blue-700 border border-blue-100">
                                      Google
                                    </span>
                                  )}
                                </div>
                                <h4 className={cn(
                                  "text-sm font-black leading-tight",
                                  session.completed ? "text-emerald-800 line-through" : colors.text
                                )}>
                                  {session.title}
                                </h4>
                              </div>

                              {session.description && (
                                <p className="text-[10px] text-slate-500 line-clamp-2 leading-relaxed mb-3">
                                  {session.description}
                                </p>
                              )}
                              
                              <button
                                onClick={() => toggleSessionComplete(session)}
                                className={cn(
                                  "w-full py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all duration-300 flex items-center justify-center gap-2 relative overflow-hidden",
                                  session.completed 
                                    ? "bg-emerald-500 text-white shadow-md shadow-emerald-200" 
                                    : "bg-white border border-slate-100 text-slate-400 hover:border-emerald-500 hover:text-emerald-600 shadow-sm"
                                )}
                              >
                                <AnimatePresence>
                                  {session.completed && (
                                    <>
                                      <motion.div
                                        key="check"
                                        initial={{ scale: 0, rotate: -45 }}
                                        animate={{ scale: 1, rotate: 0 }}
                                        exit={{ scale: 0, rotate: 45 }}
                                        transition={{ type: "spring", stiffness: 400, damping: 25 }}
                                        className="absolute left-[20%] md:left-[30%] z-10"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" />
                                      </motion.div>
                                      <motion.div
                                        key="ripple"
                                        initial={{ scale: 0.8, opacity: 0.8 }}
                                        animate={{ scale: 3, opacity: 0 }}
                                        transition={{ duration: 0.5, ease: "easeOut" }}
                                        className="absolute inset-0 bg-emerald-400"
                                      />
                                    </>
                                  )}
                                </AnimatePresence>
                                <span className="relative z-10 font-black">
                                  {session.completed ? (
                                    translate(lang, "تم الإنجاز", "Terminé")
                                  ) : (
                                    translate(lang, "إكمال الحصة", "Compléter la session")
                                  )}
                                </span>
                              </button>
                            </motion.div>
                          );
                        })}
                      </div>
                    );
                  })
                ) : dayGoogleEvents.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center py-12 bg-slate-50/50 rounded-3xl border border-dashed border-slate-100 opacity-60">
                    <Clock className="w-8 h-8 text-slate-200 mb-2" />
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                      {translate(lang, "مساحة حرة", "Espace libre")}
                    </p>
                  </div>
                ) : null}

                {dayGoogleEvents.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <span className="text-[8px] font-black uppercase tracking-widest text-blue-600 px-1 block">
                      Google Calendar
                    </span>
                    {dayGoogleEvents.map((ev) => {
                      const startLabel = ev.start?.dateTime
                        ? format(new Date(ev.start.dateTime), 'HH:mm')
                        : translate(lang, 'اليوم كامل', 'Journée');
                      return (
                        <button
                          key={ev.id}
                          onClick={() => setShowGoogleModal(true)}
                          className="w-full text-left p-2.5 rounded-2xl border border-blue-100 bg-blue-50/60 hover:bg-blue-50 transition-colors"
                        >
                          <p className="text-[9px] font-bold text-blue-600">{startLabel}</p>
                          <p className="text-[11px] font-bold text-slate-800 truncate">
                            {ev.summary || translate(lang, 'بدون عنوان', '(Sans titre)')}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Generation / Add Modal */}
      <AnimatePresence>
        {showForm && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-[40px] p-8 md:p-10 max-w-lg w-full shadow-2xl relative overflow-hidden max-h-[90vh] overflow-y-auto"
            >
              <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-primary-500 via-purple-500 to-pink-500" />
              
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-4">
                  <div className="bg-primary-50 p-3 rounded-2xl">
                    <Plus className="w-6 h-6 text-primary-600" />
                  </div>
                  <div>
                    <h3 className="text-2xl font-black text-slate-900">
                      {translate(lang, "حصة جديدة", "Nouvelle Session")}
                    </h3>
                    <p className="text-slate-500 text-sm">
                      {translate(lang, "إضافة حصة مراجعة يدوياً", "Ajoute manuellement une session")}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 block">
                    {translate(lang, "العنوان", "Titre")}
                  </label>
                  <input 
                    type="text" 
                    value={manualSession.title}
                    onChange={(e) => setManualSession({...manualSession, title: e.target.value})}
                    className="w-full bg-slate-50 border-none rounded-2xl px-4 py-3 font-bold text-slate-700 outline-none focus:ring-2 focus:ring-primary-500"
                    placeholder={translate(lang, "مثال: مراجعة الرياضيات - الدوال", "Ex: Révision Maths")}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 block">
                      {translate(lang, "التاريخ", "Date")}
                    </label>
                    <input 
                      type="date" 
                      value={manualSession.date}
                      onChange={(e) => setManualSession({...manualSession, date: e.target.value})}
                      className="w-full bg-slate-50 border-none rounded-2xl px-4 py-3 font-bold text-slate-700 outline-none focus:ring-2 focus:ring-primary-500"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 block">
                      {translate(lang, "الساعة", "Heure")}
                    </label>
                    <input 
                      type="time" 
                      value={manualSession.startTime}
                      onChange={(e) => setManualSession({...manualSession, startTime: e.target.value})}
                      className="w-full bg-slate-50 border-none rounded-2xl px-4 py-3 font-bold text-slate-700 outline-none focus:ring-2 focus:ring-primary-500"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 block">
                      {translate(lang, "المدة (دقائق)", "Durée (min)")}
                    </label>
                    <input 
                      type="number" 
                      value={manualSession.duration}
                      onChange={(e) => setManualSession({...manualSession, duration: parseInt(e.target.value)})}
                      className="w-full bg-slate-50 border-none rounded-2xl px-4 py-3 font-bold text-slate-700 outline-none focus:ring-2 focus:ring-primary-500"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 block">
                      {translate(lang, "المادة", "Matière")}
                    </label>
                    <input 
                      type="text" 
                      value={manualSession.subjectId}
                      onChange={(e) => setManualSession({...manualSession, subjectId: e.target.value})}
                      className="w-full bg-slate-50 border-none rounded-2xl px-4 py-3 font-bold text-slate-700 outline-none focus:ring-2 focus:ring-primary-500"
                      placeholder={translate(lang, "رياضيات، علوم، فيزياء...", "Maths, Physique...")}
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 block">
                    {translate(lang, "الوصف", "Description")}
                  </label>
                  <textarea 
                    value={manualSession.description}
                    onChange={(e) => setManualSession({...manualSession, description: e.target.value})}
                    className="w-full bg-slate-50 border-none rounded-2xl px-4 py-3 font-bold text-slate-700 outline-none focus:ring-2 focus:ring-primary-500 h-24 resize-none"
                    placeholder={translate(lang, "تفاصيل الحصة والدروس المراد مراجعتها...", "Détails de la session...")}
                  />
                </div>

                <div className="flex gap-3 pt-4">
                  <button
                    onClick={() => setShowForm(false)}
                    className="flex-1 py-4 rounded-2xl font-bold text-slate-500 hover:bg-slate-50 transition-all"
                  >
                    {translate(lang, "إلغاء", "Annuler")}
                  </button>
                  <button
                    onClick={handleAddManualSession}
                    className="flex-1 py-4 bg-primary-600 text-white rounded-2xl font-bold shadow-lg shadow-primary-100 hover:bg-primary-700 transition-all"
                  >
                    {translate(lang, "إضافة", "Ajouter")}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Modal */}
      <AnimatePresence>
        {editingSession && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-[40px] p-8 md:p-10 max-w-lg w-full shadow-2xl relative overflow-hidden max-h-[90vh] overflow-y-auto"
            >
              <div className="absolute top-0 left-0 right-0 h-2 bg-primary-600" />
              
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-4">
                  <div className="bg-primary-50 p-3 rounded-2xl">
                    <Edit2 className="w-6 h-6 text-primary-600" />
                  </div>
                  <div>
                    <h3 className="text-2xl font-black text-slate-900">
                      {translate(lang, "تعديل الحصة", "Modifier Session")}
                    </h3>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 block">
                    {translate(lang, "العنوان", "Titre")}
                  </label>
                  <input 
                    type="text" 
                    value={editingSession.title}
                    onChange={(e) => setEditingSession({...editingSession, title: e.target.value})}
                    className="w-full bg-slate-50 border-none rounded-2xl px-4 py-3 font-bold text-slate-700 outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 block">
                      {translate(lang, "التاريخ", "Date")}
                    </label>
                    <input 
                      type="date" 
                      value={editingSession.date}
                      onChange={(e) => setEditingSession({...editingSession, date: e.target.value})}
                      className="w-full bg-slate-50 border-none rounded-2xl px-4 py-3 font-bold text-slate-700 outline-none focus:ring-2 focus:ring-primary-500"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 block">
                      {translate(lang, "الساعة", "Heure")}
                    </label>
                    <input 
                      type="time" 
                      value={editingSession.startTime || '08:00'}
                      onChange={(e) => setEditingSession({...editingSession, startTime: e.target.value})}
                      className="w-full bg-slate-50 border-none rounded-2xl px-4 py-3 font-bold text-slate-700 outline-none focus:ring-2 focus:ring-primary-500"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 block">
                      {translate(lang, "المدة (دقائق)", "Durée (min)")}
                    </label>
                    <input 
                      type="number" 
                      value={editingSession.duration}
                      onChange={(e) => setEditingSession({...editingSession, duration: parseInt(e.target.value)})}
                      className="w-full bg-slate-50 border-none rounded-2xl px-4 py-3 font-bold text-slate-700 outline-none focus:ring-2 focus:ring-primary-500"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 block">
                    {translate(lang, "الوصف", "Description")}
                  </label>
                  <textarea 
                    value={editingSession.description}
                    onChange={(e) => setEditingSession({...editingSession, description: e.target.value})}
                    className="w-full bg-slate-50 border-none rounded-2xl px-4 py-3 font-bold text-slate-700 outline-none focus:ring-2 focus:ring-primary-500 h-24 resize-none"
                  />
                </div>

                <div className="flex gap-3 pt-4">
                  <button
                    onClick={() => setEditingSession(null)}
                    className="flex-1 py-4 rounded-2xl font-bold text-slate-500 hover:bg-slate-50 transition-all"
                  >
                    {translate(lang, "إلغاء", "Annuler")}
                  </button>
                  <button
                    onClick={handleUpdateSession}
                    className="flex-1 py-4 bg-primary-600 text-white rounded-2xl font-bold shadow-lg shadow-primary-100 hover:bg-primary-700 transition-all"
                  >
                    {translate(lang, "حفظ التغييرات", "Enregistrer")}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Google Calendar Integration Modal */}
      <GoogleCalendarModal
        isOpen={showGoogleModal}
        onClose={() => setShowGoogleModal(false)}
        lang={lang}
        periodLabel={
          view === 'week'
            ? `${format(days[0], 'd MMM', { locale: currentLocale })} - ${format(days[6], 'd MMM yyyy', { locale: currentLocale })}`
            : format(currentDate, 'EEEE d MMMM yyyy', { locale: currentLocale })
        }
        isConnected={Boolean(googleToken)}
        isConnecting={isConnectingGoogle}
        isLoadingEvents={isLoadingGoogleEvents}
        isMutating={isMutatingGoogle}
        error={googleError}
        needsReconnect={googleNeedsReconnect}
        events={googleEvents}
        periodSessions={sessions.filter((s) => days.some((d) => isSameDay(new Date(s.date), d)))}
        onConnect={handleConnectGoogle}
        onDisconnect={handleDisconnectGoogle}
        onRefreshEvents={() => loadGoogleEvents()}
        onImportEvent={handleImportGoogleEvent}
        onExecuteAction={handleExecuteCalendarAction}
      />

      {/* Delete Linked Session Confirmation Dialog */}
      <AnimatePresence>
        {sessionToDelete && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4"
            >
              <h4 className="font-black text-slate-900 text-lg">
                {translate(lang, 'حذف الحصة المرتبطة', 'Supprimer la session liée')}
              </h4>
              <p className="text-sm text-slate-600 leading-relaxed">
                {translate(
                  lang,
                  `الحصة "${sessionToDelete.title}" مرتبطة بـ Google Calendar. هل تريد حذفها من Google Calendar أيضاً؟`,
                  `La session « ${sessionToDelete.title} » est liée à Google Calendar. Veux-tu aussi la supprimer de Google Calendar ?`
                )}
              </p>
              <div className="flex flex-col gap-2 pt-2">
                <button
                  onClick={() => confirmDeleteSession(true)}
                  className="w-full py-3 rounded-2xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition-colors"
                >
                  {translate(lang, 'حذف من هنا ومن Google Calendar', 'Supprimer ici et sur Google Calendar')}
                </button>
                <button
                  onClick={() => confirmDeleteSession(false)}
                  className="w-full py-3 rounded-2xl bg-slate-100 text-slate-800 text-xs font-bold hover:bg-slate-200 transition-colors"
                >
                  {translate(lang, 'حذف من Bac Tracker فقط', 'Supprimer uniquement de Bac Tracker')}
                </button>
                <button
                  onClick={() => setSessionToDelete(null)}
                  className="w-full py-2.5 rounded-2xl text-slate-500 text-xs font-bold hover:bg-slate-50 transition-colors"
                >
                  {translate(lang, 'إلغاء', 'Annuler')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Update Linked Session on Google Calendar Confirmation Dialog */}
      <AnimatePresence>
        {sessionToUpdateOnGoogle && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4"
            >
              <h4 className="font-black text-slate-900 text-lg">
                {translate(lang, 'تحديث Google Calendar؟', 'Mettre à jour Google Calendar ?')}
              </h4>
              <p className="text-sm text-slate-600 leading-relaxed">
                {translate(
                  lang,
                  `تم تعديل "${sessionToUpdateOnGoogle.title}" محلياً. هل تريد تحديث الحدث المرتبط في Google Calendar أيضاً؟`,
                  `« ${sessionToUpdateOnGoogle.title} » a été modifiée dans Bac Tracker. Veux-tu mettre à jour l'événement correspondant dans Google Calendar ?`
                )}
              </p>
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setSessionToUpdateOnGoogle(null)}
                  className="flex-1 py-3 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 transition-colors"
                >
                  {translate(lang, 'لاحقاً', 'Plus tard')}
                </button>
                <button
                  onClick={handleConfirmUpdateGoogleEvent}
                  className="flex-1 py-3 rounded-2xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors"
                >
                  {translate(lang, 'تحديث الآن', 'Mettre à jour')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
