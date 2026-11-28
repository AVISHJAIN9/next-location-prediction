import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '../../context/ToastContext';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

export const ToastContainer = () => {
  const { toasts, removeToast } = useToast();

  const getAccent = (type) => {
    switch (type) {
      case 'success':
        return {
          icon: <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />,
          barBg: 'bg-emerald-500',
          indicator: 'bg-emerald-500/20 text-emerald-500 border-emerald-500/30',
        };
      case 'warning':
        return {
          icon: <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />,
          barBg: 'bg-amber-500',
          indicator: 'bg-amber-500/20 text-amber-500 border-amber-500/30',
        };
      case 'error':
        return {
          icon: <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />,
          barBg: 'bg-rose-500',
          indicator: 'bg-rose-500/20 text-rose-500 border-rose-500/30',
        };
      default:
        return {
          icon: <Info className="w-4 h-4 text-cyan-500 shrink-0" />,
          barBg: 'bg-cyan-500',
          indicator: 'bg-cyan-500/20 text-cyan-500 border-cyan-500/30',
        };
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none">
      <AnimatePresence mode="popLayout">
        {toasts.map((toast) => {
          const accent = getAccent(toast.type);

          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95, transition: { duration: 0.15 } }}
              transition={{ type: 'spring', damping: 25, stiffness: 350 }}
              className="pointer-events-auto relative overflow-hidden glass-hud rounded-xl p-3.5 flex items-start gap-3 text-xs shadow-2xl"
            >
              {/* Left Accent Bar */}
              <div className={`absolute left-0 top-0 bottom-0 w-1 ${accent.barBg}`} />

              <div className="pl-1 pt-0.5">{accent.icon}</div>

              <div className="flex-1 min-w-0 pr-2">
                <p className="font-medium text-stone-900 dark:text-zinc-100 leading-relaxed break-words">
                  {toast.message}
                </p>
              </div>

              <button
                onClick={() => removeToast(toast.id)}
                className="p-1 rounded-lg text-stone-400 hover:text-stone-900 dark:text-zinc-500 dark:hover:text-zinc-200 transition-colors shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              {/* Animated Draining Progress Bar */}
              <motion.div
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: 4, ease: 'linear' }}
                style={{ originX: 0 }}
                className={`absolute bottom-0 left-0 right-0 h-0.5 ${accent.barBg} opacity-40`}
              />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};

export default ToastContainer;
