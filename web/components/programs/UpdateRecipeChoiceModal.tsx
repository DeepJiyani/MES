/* eslint-disable */
'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import {
  X,
  BookOpen,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Info,
} from 'lucide-react';

export interface UpdateRecipeChoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  program: any;
  onSelectInstanceOnly: () => void;
}

export function UpdateRecipeChoiceModal({
  isOpen,
  onClose,
  program,
  onSelectInstanceOnly,
}: UpdateRecipeChoiceModalProps) {
  const router = useRouter();

  if (!isOpen || !program) return null;

  const recipeId =
    program.recipe?.id ||
    program.recipe?.recipe_id ||
    program.recipe_id;

  const handleGoToMasterRecipe = () => {
    onClose();
    if (recipeId) {
      const returnUrl = encodeURIComponent(`/programs/${program.id}`);
      router.push(`/lab/new?duplicateRecipeId=${encodeURIComponent(recipeId)}&returnUrl=${returnUrl}`);
    } else {
      router.push('/recipes');
    }
  };

  const handleSelectInstance = () => {
    onClose();
    onSelectInstanceOnly();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full flex flex-col border border-slate-200 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-start justify-between bg-slate-50">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-blue-100 text-blue-700 rounded-lg">
                <BookOpen className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Update Recipe
                </h2>
                <p className="text-xs text-slate-500 font-mono">
                  Program: {program.program_id}
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Choices */}
        <div className="p-5 sm:p-6 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Select the scope of recipe changes. Mill Master authorization allows modifying standard formulations or tuning parameters for this specific batch.
          </p>

          {/* Option 1: Update Main Recipe */}
          <div className="border border-slate-200 hover:border-blue-300 rounded-xl p-4 bg-slate-50/50 hover:bg-blue-50/20 transition group">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-slate-900 text-sm group-hover:text-blue-700 transition">
                    Update Main Recipe
                  </h3>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-200">
                    Mill-Wide Standard
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-purple-100 text-purple-800 border border-purple-200">
                    Requires Approval
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed pt-1">
                  Creates a new revision of the Master Recipe. Master recipes require laboratory formulation, testing, and formal mill approval before they become active.
                </p>
                <div className="pt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
                  <Info className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                  <span>Does not immediately alter this running Program until assigned.</span>
                </div>
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={handleGoToMasterRecipe}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-medium text-xs flex items-center gap-1.5 transition shadow-2xs"
              >
                <span>Create New Revision</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Option 2: Change for This Instance Only */}
          <div className="border-2 border-amber-300 hover:border-amber-400 rounded-xl p-4 bg-amber-50/30 hover:bg-amber-50/50 transition group">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-amber-950 text-sm group-hover:text-amber-900 transition flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    Change for This Instance Only
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                    Isolated Override
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Immediate Effect
                  </span>
                </div>
                <p className="text-xs text-amber-900/80 leading-relaxed pt-1">
                  Adjust process parameters (chemical &amp; color dosages, temperatures, ramp rates, hold times, wash cycles) specifically for Program <strong className="font-mono">{program.program_id}</strong>.
                </p>
                <div className="pt-2 flex items-center gap-1.5 text-[11px] font-medium text-amber-800">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>The Master Recipe remains untouched and isolated from other programs.</span>
                </div>
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-amber-200 flex justify-end">
              <button
                type="button"
                onClick={handleSelectInstance}
                className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 transition shadow-2xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Customize This Program</span>
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3.5 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold rounded-lg transition text-xs"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
