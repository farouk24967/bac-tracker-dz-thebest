import React, { useState } from 'react';
import { signInWithGoogle } from '../firebase';
import { GraduationCap, Loader2, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export const GoogleLogoIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    className={className}
    version="1.1"
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 48 48"
    aria-hidden="true"
  >
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
    <path fill="none" d="M0 0h48v48H0z" />
  </svg>
);

export const Auth: React.FC = () => {
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      await signInWithGoogle();
    } catch (error) {
      console.error("Login failed:", error);
      setAuthNotice("La connexion a été annulée ou bloquée. Autorise les fenêtres pop-up et réessaie.");
      setIsLoggingIn(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-white relative">
      <div className="max-w-sm w-full relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center"
        >
          {/* Custom Logo Image (Fallback to icon if missing) */}
          <div className="flex flex-col items-center justify-center mb-10">
            <img
              src="/logo.png"
              alt="Bac Tracker Logo"
              className="w-48 md:w-64 h-auto object-contain mb-4"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
                e.currentTarget.parentElement?.querySelector('.fallback-logo')?.classList.remove('hidden');
              }}
            />

            <div className="fallback-logo hidden inline-flex items-center justify-center w-20 h-20 bg-blue-600 rounded-3xl mb-4 shadow-xl shadow-blue-200">
              <GraduationCap className="w-10 h-10 text-white" />
            </div>

            <h1 className="fallback-logo hidden text-4xl font-black text-slate-900 tracking-tight">
              Bac Tracker
            </h1>
          </div>

          <p className="text-slate-500 mb-6 text-lg font-medium leading-relaxed">
            L'excellence au Bac algérien commence ici. Prépare ton avenir avec l'IA.
          </p>
          <p className="text-slate-400 mb-10 text-xs font-medium leading-relaxed">
            Connecte-toi pour accéder à ton espace de révision et synchroniser tes sessions avec Google Calendar.
          </p>

          <AnimatePresence mode="wait">
            {!isLoggingIn ? (
              <motion.button
                key="login-btn"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={handleLogin}
                className="w-full flex items-center justify-center gap-3 bg-white text-slate-800 border border-slate-300 font-semibold py-4 px-6 rounded-full hover:bg-slate-50 hover:border-slate-400 transition-all active:scale-[0.98] shadow-sm"
              >
                <GoogleLogoIcon className="w-5 h-5 shrink-0" />
                <span>Se connecter avec Google</span>
              </motion.button>
            ) : (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex flex-col items-center gap-4 py-4"
              >
                <Loader2 className="w-8 h-8 text-slate-900 animate-spin" />
                <p className="text-slate-900 font-bold">Connexion en cours...</p>
              </motion.div>
            )}
          </AnimatePresence>

          {authNotice && (
            <div className="mt-4 flex items-start gap-2 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-left text-xs text-amber-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{authNotice}</span>
            </div>
          )}

          <p className="mt-8 text-slate-400 text-xs font-medium">
            En continuant, tu acceptes nos conditions d'utilisation.
          </p>
        </motion.div>
      </div>
    </div>
  );
};
