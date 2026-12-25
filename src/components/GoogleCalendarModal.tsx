import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Calendar,
  RefreshCw,
  CheckCircle2,
  Trash2,
  Upload,
  Download,
  ExternalLink,
  AlertCircle,
  Loader2,
  LogOut,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import { format } from 'date-fns';
import { ScheduledSession, Language } from '../types';
import { GoogleCalendarEvent, safeExternalUrl } from '../services/googleCalendarService';
import { GoogleLogoIcon } from './Auth';
import { cn } from '../lib/utils';
import { translate } from '../utils/i18n';

export type PendingCalendarAction =
  | { type: 'sync-all'; sessions: ScheduledSession[] }
  | { type: 'sync-one'; session: ScheduledSession; isUpdate: boolean }
  | { type: 'delete-event'; eventId: string; title: string; linkedSessionId?: string };

interface GoogleCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  periodLabel: string;
  isConnected: boolean;
  isConnecting: boolean;
  isLoadingEvents: boolean;
  isMutating: boolean;
  error: string | null;
  needsReconnect: boolean;
  events: GoogleCalendarEvent[];
  periodSessions: ScheduledSession[];
  onConnect: () => void;
  onDisconnect: () => void;
  onRefreshEvents: () => void;
  onImportEvent: (event: GoogleCalendarEvent) => Promise<void>;
  onExecuteAction: (action: PendingCalendarAction) => Promise<void>;
}

export const GoogleCalendarModal: React.FC<GoogleCalendarModalProps> = ({
  isOpen,
  onClose,
  lang,
  periodLabel,
  isConnected,
  isConnecting,
  isLoadingEvents,
  isMutating,
  error,
  needsReconnect,
  events,
  periodSessions,
  onConnect,
  onDisconnect,
  onRefreshEvents,
  onImportEvent,
  onExecuteAction,
}) => {
  const [activeSection, setActiveSection] = useState<'sync' | 'events'>('sync');
  const [pendingAction, setPendingAction] = useState<PendingCalendarAction | null>(null);
  const [importingEventId, setImportingEventId] = useState<string | null>(null);

  const unsyncedSessions = periodSessions.filter((s) => !s.googleEventId);
  const linkedEventIds = new Set(
    periodSessions.map((s) => s.googleEventId).filter(Boolean) as string[]
  );

  const handleConfirm = async () => {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);
    await onExecuteAction(action);
  };

  const handleImport = async (event: GoogleCalendarEvent) => {
    setImportingEventId(event.id);
    try {
      await onImportEvent(event);
    } finally {
      setImportingEventId(null);
    }
  };

  const formatEventTime = (event: GoogleCalendarEvent) => {
    if (!event.start?.dateTime) {
      return event.start?.date || translate(lang, 'طوال اليوم', 'Toute la journée');
    }
    const start = new Date(event.start.dateTime);
    const end = event.end?.dateTime ? new Date(event.end.dateTime) : null;
    const datePart = format(start, 'dd/MM/yyyy');
    const timePart = end
      ? `${format(start, 'HH:mm')} - ${format(end, 'HH:mm')}`
      : format(start, 'HH:mm');
    return `${datePart} • ${timePart}`;
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            className="bg-white rounded-[36px] p-6 md:p-8 max-w-2xl w-full shadow-2xl relative overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-[#4285F4] via-[#34A853] to-[#FBBC05]" />

            {/* Header */}
            <div className="flex items-start justify-between gap-4 mb-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0">
                  <GoogleLogoIcon className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-xl font-black text-slate-900">Google Calendar</h3>
                    {isConnected && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        {translate(lang, 'متصل', 'Connecté')}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 font-medium">{periodLabel}</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto custom-scrollbar pr-1 space-y-5">
              {!isConnected || needsReconnect ? (
                <div className="py-8 px-4 text-center space-y-5">
                  <div className="mx-auto w-16 h-16 rounded-3xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Calendar className="w-8 h-8" />
                  </div>
                  <div className="space-y-2 max-w-md mx-auto">
                    <h4 className="text-lg font-black text-slate-900">
                      {needsReconnect
                        ? translate(
                            lang,
                            'أعد الاتصال بـ Google Calendar',
                            'Reconnecte Google Calendar'
                          )
                        : translate(
                            lang,
                            'اربط حصصك بـ Google Calendar',
                            'Connecte ton Google Calendar'
                          )}
                    </h4>
                    <p className="text-sm text-slate-500 leading-relaxed">
                      {translate(
                        lang,
                        'اعرض أحداثك الحقيقية، أضف حصص المراجعة إلى تقويمك، وقم بالتحديث أو الحذف دائماً بعد تأكيدك.',
                        'Affiche tes événements réels, ajoute tes sessions de révision à ton agenda et modifie ou supprime uniquement après ta confirmation.'
                      )}
                    </p>
                  </div>

                  {error && (
                    <div className="max-w-md mx-auto flex items-start gap-2 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-left text-xs text-amber-800">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="flex justify-center pt-2">
                    <button
                      onClick={onConnect}
                      disabled={isConnecting}
                      className="inline-flex items-center justify-center gap-3 bg-white text-slate-800 border border-slate-300 font-semibold py-3.5 px-7 rounded-full hover:bg-slate-50 hover:border-slate-400 transition-all shadow-sm disabled:opacity-60"
                    >
                      {isConnecting ? (
                        <Loader2 className="w-5 h-5 animate-spin text-slate-600" />
                      ) : (
                        <GoogleLogoIcon className="w-5 h-5" />
                      )}
                      <span>
                        {translate(lang, 'المتابعة باستخدام Google', 'Se connecter avec Google')}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Error Banner */}
                  {error && (
                    <div className="flex items-start justify-between gap-3 rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{error}</span>
                      </div>
                      <button
                        onClick={onRefreshEvents}
                        className="font-bold underline whitespace-nowrap hover:text-red-900"
                      >
                        {translate(lang, 'إعادة المحاولة', 'Réessayer')}
                      </button>
                    </div>
                  )}

                  {/* Section Switcher & Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl">
                      <button
                        onClick={() => setActiveSection('sync')}
                        className={cn(
                          'px-4 py-2 rounded-xl text-xs font-bold transition-all',
                          activeSection === 'sync'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-500 hover:text-slate-700'
                        )}
                      >
                        {translate(lang, 'حصصي', 'Mes sessions')} ({periodSessions.length})
                      </button>
                      <button
                        onClick={() => setActiveSection('events')}
                        className={cn(
                          'px-4 py-2 rounded-xl text-xs font-bold transition-all',
                          activeSection === 'events'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-500 hover:text-slate-700'
                        )}
                      >
                        {translate(lang, 'أحداث Google', 'Événements Google')} ({events.length})
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={onRefreshEvents}
                        disabled={isLoadingEvents}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-50"
                      >
                        <RefreshCw
                          className={cn('w-3.5 h-3.5', isLoadingEvents && 'animate-spin')}
                        />
                        {translate(lang, 'تحديث', 'Actualiser')}
                      </button>
                      <button
                        onClick={onDisconnect}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        {translate(lang, 'فصل', 'Déconnecter')}
                      </button>
                    </div>
                  </div>

                  {/* Section Content */}
                  {activeSection === 'sync' ? (
                    <div className="space-y-4">
                      {periodSessions.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-100">
                          <div className="text-xs text-slate-600 font-medium">
                            {unsyncedSessions.length > 0
                              ? translate(
                                  lang,
                                  `${unsyncedSessions.length} حصة غير متزامنة في هذه الفترة.`,
                                  `${unsyncedSessions.length} session(s) non synchronisée(s) sur cette période.`
                                )
                              : translate(
                                  lang,
                                  'جميع حصص هذه الفترة متزامنة مع Google Calendar.',
                                  'Toutes les sessions de cette période sont synchronisées.'
                                )}
                          </div>
                          {unsyncedSessions.length > 0 && (
                            <button
                              disabled={isMutating}
                              onClick={() =>
                                setPendingAction({
                                  type: 'sync-all',
                                  sessions: unsyncedSessions,
                                })
                              }
                              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-all disabled:opacity-50"
                            >
                              {isMutating ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Upload className="w-3.5 h-3.5" />
                              )}
                              {translate(
                                lang,
                                `مزامنة الكل (${unsyncedSessions.length})`,
                                `Synchroniser (${unsyncedSessions.length})`
                              )}
                            </button>
                          )}
                        </div>
                      )}

                      {periodSessions.length === 0 ? (
                        <div className="py-10 text-center rounded-3xl border border-dashed border-slate-200 bg-slate-50/50">
                          <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                          <p className="text-sm font-bold text-slate-500">
                            {translate(
                              lang,
                              'لا توجد حصص مجدولة في هذه الفترة.',
                              'Aucune session planifiée sur cette période.'
                            )}
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {periodSessions.map((session) => {
                            const isSynced = Boolean(session.googleEventId);
                            const safeLink = safeExternalUrl(session.googleEventLink);
                            return (
                              <div
                                key={session.id}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-slate-100 bg-white shadow-sm"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <p className="font-bold text-sm text-slate-900 truncate">
                                      {session.title}
                                    </p>
                                    {isSynced && (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 px-2 py-0.5 text-[10px] font-bold">
                                        <CheckCircle2 className="w-3 h-3" />
                                        Google
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-slate-500 mt-0.5">
                                    {session.date} • {session.startTime || '08:00'} ({session.duration}{' '}
                                    min)
                                    {session.subjectId ? ` • ${session.subjectId}` : ''}
                                  </p>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  {safeLink && (
                                    <a
                                      href={safeLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-primary-600 hover:bg-primary-50 transition-colors"
                                      title="Ouvrir dans Google Calendar"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                  <button
                                    disabled={isMutating}
                                    onClick={() =>
                                      setPendingAction({
                                        type: 'sync-one',
                                        session,
                                        isUpdate: isSynced,
                                      })
                                    }
                                    className={cn(
                                      'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors disabled:opacity-50',
                                      isSynced
                                        ? 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                                        : 'bg-primary-600 text-white hover:bg-primary-700'
                                    )}
                                  >
                                    <Upload className="w-3.5 h-3.5" />
                                    {isSynced
                                      ? translate(lang, 'تحديث', 'Mettre à jour')
                                      : translate(lang, 'إضافة', 'Ajouter')}
                                  </button>
                                  {isSynced && session.googleEventId && (
                                    <button
                                      disabled={isMutating}
                                      onClick={() =>
                                        setPendingAction({
                                          type: 'delete-event',
                                          eventId: session.googleEventId!,
                                          title: session.title,
                                          linkedSessionId: session.id,
                                        })
                                      }
                                      className="p-2 rounded-xl border border-red-100 text-red-500 hover:bg-red-50 transition-colors disabled:opacity-50"
                                      title={translate(
                                        lang,
                                        'حذف من Google Calendar',
                                        'Supprimer de Google Calendar'
                                      )}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {isLoadingEvents ? (
                        <div className="space-y-2.5">
                          {[0, 1, 2].map((i) => (
                            <div
                              key={i}
                              className="h-16 rounded-2xl bg-slate-100 animate-pulse"
                            />
                          ))}
                        </div>
                      ) : events.length === 0 ? (
                        <div className="py-10 text-center rounded-3xl border border-dashed border-slate-200 bg-slate-50/50">
                          <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                          <p className="text-sm font-bold text-slate-500">
                            {translate(
                              lang,
                              'لا توجد أحداث في Google Calendar خلال هذه الفترة.',
                              'Aucun événement Google Calendar sur cette période.'
                            )}
                          </p>
                        </div>
                      ) : (
                        events.map((event) => {
                          const alreadyLinked = linkedEventIds.has(event.id);
                          const safeLink = safeExternalUrl(event.htmlLink);
                          return (
                            <div
                              key={event.id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-slate-100 bg-white shadow-sm"
                            >
                              <div className="min-w-0">
                                <p className="font-bold text-sm text-slate-900 truncate">
                                  {event.summary || translate(lang, 'بدون عنوان', '(Sans titre)')}
                                </p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {formatEventTime(event)}
                                </p>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {safeLink && (
                                  <a
                                    href={safeLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-primary-600 hover:bg-primary-50 transition-colors"
                                    title="Ouvrir dans Google Calendar"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                )}
                                <button
                                  disabled={alreadyLinked || importingEventId === event.id}
                                  onClick={() => handleImport(event)}
                                  className={cn(
                                    'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors',
                                    alreadyLinked
                                      ? 'bg-emerald-50 text-emerald-700 cursor-default'
                                      : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                                  )}
                                >
                                  {importingEventId === event.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : alreadyLinked ? (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  ) : (
                                    <Download className="w-3.5 h-3.5" />
                                  )}
                                  {alreadyLinked
                                    ? translate(lang, 'مرتبط', 'Lié')
                                    : translate(lang, 'استيراد', 'Importer')}
                                </button>
                                <button
                                  disabled={isMutating}
                                  onClick={() =>
                                    setPendingAction({
                                      type: 'delete-event',
                                      eventId: event.id,
                                      title: event.summary || 'Événement Google Calendar',
                                    })
                                  }
                                  className="p-2 rounded-xl border border-red-100 text-red-500 hover:bg-red-50 transition-colors disabled:opacity-50"
                                  title={translate(
                                    lang,
                                    'حذف من Google Calendar',
                                    'Supprimer de Google Calendar'
                                  )}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>

          {/* Explicit Confirmation Dialog for Mutating/Destructive Google Calendar Operations */}
          <AnimatePresence>
            {pendingAction && (
              <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 space-y-4"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={cn(
                        'p-2.5 rounded-2xl shrink-0',
                        pendingAction.type === 'delete-event'
                          ? 'bg-red-50 text-red-600'
                          : 'bg-amber-50 text-amber-600'
                      )}
                    >
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-black text-slate-900 text-base">
                        {pendingAction.type === 'delete-event'
                          ? translate(
                              lang,
                              'تأكيد الحذف من Google Calendar',
                              'Confirmer la suppression'
                            )
                          : pendingAction.type === 'sync-one' && pendingAction.isUpdate
                          ? translate(
                              lang,
                              'تأكيد التحديث في Google Calendar',
                              'Confirmer la mise à jour'
                            )
                          : translate(
                              lang,
                              'تأكيد الإضافة إلى Google Calendar',
                              'Confirmer l’ajout à Google Calendar'
                            )}
                      </h4>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {pendingAction.type === 'sync-all' &&
                          translate(
                            lang,
                            `سيتم إنشاء ${pendingAction.sessions.length} حدث/أحداث في تقويم Google الرئيسي الخاص بك.`,
                            `${pendingAction.sessions.length} événement(s) vont être créés dans ton agenda Google principal :`
                          )}
                        {pendingAction.type === 'sync-one' &&
                          (pendingAction.isUpdate
                            ? translate(
                                lang,
                                `هل تريد تحديث الحدث "${pendingAction.session.title}" في Google Calendar؟`,
                                `Veux-tu mettre à jour l'événement « ${pendingAction.session.title} » dans Google Calendar ?`
                              )
                            : translate(
                                lang,
                                `هل تريد إضافة الحصة "${pendingAction.session.title}" (${pendingAction.session.date} ${pendingAction.session.startTime || '08:00'}) إلى Google Calendar؟`,
                                `Veux-tu ajouter la session « ${pendingAction.session.title} » (${pendingAction.session.date} à ${pendingAction.session.startTime || '08:00'}) à Google Calendar ?`
                              ))}
                        {pendingAction.type === 'delete-event' &&
                          translate(
                            lang,
                            `هل أنت متأكد من حذف "${pendingAction.title}" نهائياً من Google Calendar؟ لا يمكن التراجع عن هذا الإجراء.`,
                            `Veux-tu supprimer définitivement « ${pendingAction.title} » de Google Calendar ? Cette action est irréversible.`
                          )}
                      </p>
                    </div>
                  </div>

                  {pendingAction.type === 'sync-all' && (
                    <ul className="max-h-36 overflow-y-auto custom-scrollbar space-y-1 bg-slate-50 rounded-2xl p-3 text-xs text-slate-700">
                      {pendingAction.sessions.map((s) => (
                        <li key={s.id} className="truncate font-medium">
                          • {s.date} ({s.startTime || '08:00'}) — {s.title}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="flex gap-3 pt-2">
                    <button
                      onClick={() => setPendingAction(null)}
                      className="flex-1 py-3 rounded-2xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
                    >
                      {translate(lang, 'إلغاء', 'Annuler')}
                    </button>
                    <button
                      onClick={handleConfirm}
                      className={cn(
                        'flex-1 py-3 rounded-2xl text-xs font-bold text-white transition-colors',
                        pendingAction.type === 'delete-event'
                          ? 'bg-red-600 hover:bg-red-700'
                          : 'bg-slate-900 hover:bg-slate-800'
                      )}
                    >
                      {pendingAction.type === 'delete-event'
                        ? translate(lang, 'حذف', 'Supprimer')
                        : translate(lang, 'تأكيد', 'Confirmer')}
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </div>
      )}
    </AnimatePresence>
  );
};
