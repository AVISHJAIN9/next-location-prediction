import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import PlaceSearchInput from '../map/PlaceSearchInput';
import {
  ThumbsUp,
  ThumbsDown,
  CheckCircle2,
  Send,
  HelpCircle,
  RefreshCw,
} from 'lucide-react';

export const FeedbackWidget = ({ predictionId, top1PlaceName }) => {
  const { addToast } = useToast();

  const [submitted, setSubmitted] = useState(false);
  const [isCorrect, setIsCorrect] = useState(null);
  const [showCorrectionForm, setShowCorrectionForm] = useState(false);
  const [actualPlace, setActualPlace] = useState(null);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);

  if (!predictionId) return null;

  const handlePositiveFeedback = async () => {
    try {
      setLoading(true);
      await api.submitFeedback({
        prediction_id: predictionId,
        is_correct: true,
        comment: 'User validated top-1 prediction as correct',
      });
      setIsCorrect(true);
      setSubmitted(true);
      addToast('Positive ground-truth feedback recorded for live A/B evaluation!', 'success');
    } catch (err) {
      addToast(`Feedback failed: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleNegativeFeedbackSubmit = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      await api.submitFeedback({
        prediction_id: predictionId,
        is_correct: false,
        actual_place_id: actualPlace ? actualPlace.place_id : null,
        comment: comment.trim() || undefined,
      });
      setIsCorrect(false);
      setSubmitted(true);
      setShowCorrectionForm(false);
      addToast('Correction feedback recorded for evaluation.', 'success');
    } catch (err) {
      addToast(`Feedback failed: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass-hud rounded-2xl border border-black/[0.08] dark:border-white/[0.08] p-4 shadow-sm space-y-3 text-xs">
      <div className="flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.06] pb-2.5">
        <div>
          <h4 className="font-display font-bold text-stone-900 dark:text-stone-100">
            Ground-Truth Feedback
          </h4>
          <p className="text-[10px] font-mono text-stone-400">
            Did the user transition to #{top1PlaceName || 'Rank 1'}?
          </p>
        </div>

        {submitted && (
          <motion.span
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="flex items-center gap-1 text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-lg"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Audited & Logged</span>
          </motion.span>
        )}
      </div>

      {!submitted ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <button
              onClick={handlePositiveFeedback}
              disabled={loading}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl font-mono text-xs font-bold bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition-all disabled:opacity-50"
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              <span>Correct ({top1PlaceName || '#1'})</span>
            </button>

            <button
              onClick={() => setShowCorrectionForm(!showCorrectionForm)}
              disabled={loading}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl font-mono text-xs font-bold bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 transition-all disabled:opacity-50"
            >
              <ThumbsDown className="w-3.5 h-3.5" />
              <span>Wrong Destination</span>
            </button>
          </div>

          {/* Expanded Inline Correction Form */}
          <AnimatePresence>
            {showCorrectionForm && (
              <motion.form
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                onSubmit={handleNegativeFeedbackSubmit}
                className="p-3 rounded-xl bg-stone-50 dark:bg-stone-950/60 border border-black/[0.06] dark:border-white/[0.06] space-y-3 overflow-hidden"
              >
                <div>
                  <label className="block text-[11px] font-mono text-stone-500 mb-1">
                    Actual Venue Visited (Optional):
                  </label>
                  <PlaceSearchInput
                    onSelectPlace={(p) => setActualPlace(p)}
                    placeholder="Search actual venue..."
                  />
                  {actualPlace && (
                    <span className="text-[10px] font-mono text-emerald-500 font-semibold block mt-1">
                      Target: {actualPlace.name} ({actualPlace.category})
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-stone-500 mb-1">
                    Context Note (Optional):
                  </label>
                  <input
                    type="text"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="e.g. visited gym due to rescheduled meeting"
                    className="w-full px-3 py-1.5 text-xs font-mono rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowCorrectionForm(false)}
                    className="px-3 py-1 rounded-lg text-stone-400 hover:text-stone-600 text-[11px] font-mono"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 font-mono font-bold text-xs shadow-xs"
                  >
                    {loading ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3 h-3" />
                    )}
                    <span>Submit Correction</span>
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      ) : (
        <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-center font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
          Evaluated sample appended to feedback evaluation matrix.
        </div>
      )}
    </div>
  );
};

export default FeedbackWidget;
