import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Users, ChevronDown, Check, ShieldCheck, ShieldAlert, Sparkles } from 'lucide-react';

const PERSONA_ROLES = {
  1: { role: 'Tech Pro', area: 'Indiranagar' },
  2: { role: 'Student', area: 'Malleshwaram' },
  3: { role: 'Freelance', area: 'Koramangala' },
  4: { role: 'Corporate', area: 'Whitefield' },
  5: { role: 'Cold Start', area: 'New Persona' },
};

export const DemoUserSwitcher = () => {
  const { user, demoUsers, switchDemoUser } = useAuth();
  const { addToast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [switchingId, setSwitchingId] = useState(null);
  const dropdownRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectUser = async (demoUser) => {
    if (demoUser.id === user?.id) {
      setIsOpen(false);
      return;
    }

    try {
      setSwitchingId(demoUser.id);
      await switchDemoUser(demoUser.id);
      addToast(`Active persona switched to ${demoUser.name}`, 'success');
      setIsOpen(false);
    } catch (err) {
      addToast(`Failed to switch persona: ${err.message}`, 'error');
    } finally {
      setSwitchingId(null);
    }
  };

  const getInitials = (name) => {
    if (!name) return 'U';
    return name
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  };

  const isColdStart = (u) => (u?.checkin_count === 0) || (u?.email && u.email.includes('coldstart'));
  const currentRole = PERSONA_ROLES[user?.id]?.role || (isColdStart(user) ? 'Cold Start' : 'Demo User');

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-stone-100/80 dark:bg-obsidian-900/80 hover:bg-stone-200/60 dark:hover:bg-obsidian-850 shadow-xs transition-all text-xs"
        title="Switch demo personas with 1-click JWT authorization"
      >
        {/* Avatar Monogram Pill */}
        <div className="w-6 h-6 rounded-lg bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-mono font-bold text-[10px] flex items-center justify-center border border-emerald-500/30">
          {getInitials(user?.name)}
        </div>

        <div className="text-left hidden sm:block">
          <div className="font-semibold text-stone-900 dark:text-zinc-100 leading-none truncate max-w-[120px]">
            {user?.name || 'Select Persona'}
          </div>
          <div className="text-[10px] font-mono text-stone-400 dark:text-zinc-500 leading-none mt-0.5">
            {currentRole}
          </div>
        </div>

        {isColdStart(user) && (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            0 visits
          </span>
        )}

        <ChevronDown
          className={`w-3.5 h-3.5 text-stone-400 dark:text-zinc-500 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="absolute right-0 mt-2 w-80 rounded-2xl glass-hud p-2 border border-black/[0.1] dark:border-white/[0.12] shadow-2xl z-[600] divide-y divide-black/[0.06] dark:divide-white/[0.06]"
          >
            <div className="px-3 py-2 text-[10px] font-mono uppercase tracking-wider text-stone-400 dark:text-zinc-500 flex items-center justify-between">
              <span>Seeded Bengaluru Personas</span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                1-Click JWT
              </span>
            </div>

            <div className="py-1 space-y-1 max-h-80 overflow-y-auto">
              {demoUsers.length === 0 ? (
                <div className="p-3 text-xs text-stone-400 text-center">Loading personas...</div>
              ) : (
                demoUsers.map((du) => {
                  const active = du.id === user?.id;
                  const cold = isColdStart(du);
                  const meta = PERSONA_ROLES[du.id] || { role: 'User', area: 'Bengaluru' };
                  const consentAllowed = du.consent?.location_tracking_allowed !== false;

                  return (
                    <button
                      key={du.id}
                      onClick={() => handleSelectUser(du)}
                      disabled={switchingId === du.id}
                      className={`w-full text-left p-2.5 rounded-xl transition-all flex items-center justify-between gap-2.5 text-xs ${
                        active
                          ? 'bg-emerald-500/10 text-emerald-950 dark:text-emerald-200 ring-1 ring-emerald-500/30'
                          : 'hover:bg-stone-100/70 dark:hover:bg-obsidian-850/70 text-stone-700 dark:text-zinc-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {/* Monogram */}
                        <div
                          className={`w-7 h-7 rounded-lg font-mono font-bold text-[11px] flex items-center justify-center shrink-0 border ${
                            active
                              ? 'bg-emerald-500 text-white border-emerald-400'
                              : 'bg-stone-200/80 dark:bg-obsidian-800 text-stone-600 dark:text-zinc-400 border-black/[0.06] dark:border-white/[0.06]'
                          }`}
                        >
                          {getInitials(du.name)}
                        </div>

                        <div className="min-w-0">
                          <div className="font-semibold text-stone-900 dark:text-zinc-100 flex items-center gap-1.5">
                            <span className="truncate">{du.name}</span>
                            {cold && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 shrink-0">
                                Cold Start
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-mono text-stone-400 dark:text-zinc-500 truncate">
                            {meta.role} • {meta.area}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {/* Live Visit Count Chip */}
                        <span className="tabular-data text-[10px] px-1.5 py-0.5 rounded bg-stone-100 dark:bg-obsidian-800 text-stone-500 dark:text-zinc-400 border border-black/[0.04] dark:border-white/[0.06]">
                          {du.checkin_count} visits
                        </span>

                        {/* Consent status dot */}
                        <span
                          className={`w-2 h-2 rounded-full ${
                            consentAllowed ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                          title={consentAllowed ? 'Tracking consent active' : 'Consent restricted'}
                        />

                        {active && <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default DemoUserSwitcher;
