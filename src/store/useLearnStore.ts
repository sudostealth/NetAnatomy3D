import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { LessonData } from '../data/schemas';

interface LearnProgressState {
  lessonQuizAnswers: Record<string, Record<string, number>>;
  completedLessons: string[];
  tryItCompleted: string[];
  inspectedFaultParts: Record<string, string[]>;
  solvedFaults: string[];
  earnedBadges: string[];
  predictStreak: number;
  predictBestStreak: number;
  predictCorrectCount: number;
  predictTotalCount: number;
  layerQuizAnswers: Record<string, number>;
  completedLayers: number[];
  layerSortSolved: string[];
  layerTicketsSolved: string[];
  answerLessonQuestion: (
    lesson: LessonData,
    questionId: string,
    optionIndex: number,
  ) => void;
  markTryItDone: (lessonId: string) => void;
  markFaultPartInspected: (faultId: string, partId: string) => void;
  markFaultSolved: (faultId: string, badgeId: string) => void;
  recordPrediction: (correct: boolean) => void;
  answerLayerQuestion: (
    layerNumber: number,
    questionId: string,
    optionIndex: number,
    layerComplete: boolean,
  ) => void;
  markLayerSortSolved: (itemId: string) => void;
  markLayerTicketSolved: (ticketId: string) => void;
  resetProgress: () => void;
}

export const useLearnStore = create<LearnProgressState>()(
  persist(
    (set) => ({
      lessonQuizAnswers: {},
      completedLessons: [],
      tryItCompleted: [],
      inspectedFaultParts: {},
      solvedFaults: [],
      earnedBadges: [],
      predictStreak: 0,
      predictBestStreak: 0,
      predictCorrectCount: 0,
      predictTotalCount: 0,
      layerQuizAnswers: {},
      completedLayers: [],
      layerSortSolved: [],
      layerTicketsSolved: [],

      answerLessonQuestion: (lesson, questionId, optionIndex) =>
        set((state) => {
          const prevLessonAnswers = state.lessonQuizAnswers[lesson.id] ?? {};
          const nextLessonAnswers = {
            ...prevLessonAnswers,
            [questionId]: optionIndex,
          };

          const allAnsweredCorrectly = lesson.quiz.every(
            (q) => nextLessonAnswers[q.id] === q.correctIndex,
          );

          const nextCompleted =
            allAnsweredCorrectly && !state.completedLessons.includes(lesson.id)
              ? [...state.completedLessons, lesson.id]
              : state.completedLessons;

          const nextBadges =
            allAnsweredCorrectly && !state.earnedBadges.includes(lesson.badgeId)
              ? [...state.earnedBadges, lesson.badgeId]
              : state.earnedBadges;

          return {
            lessonQuizAnswers: {
              ...state.lessonQuizAnswers,
              [lesson.id]: nextLessonAnswers,
            },
            completedLessons: nextCompleted,
            earnedBadges: nextBadges,
          };
        }),

      markTryItDone: (lessonId) =>
        set((state) => {
          if (state.tryItCompleted.includes(lessonId)) return state;
          return { tryItCompleted: [...state.tryItCompleted, lessonId] };
        }),

      markFaultPartInspected: (faultId, partId) =>
        set((state) => {
          const prev = state.inspectedFaultParts[faultId] ?? [];
          if (prev.includes(partId)) return state;
          return {
            inspectedFaultParts: {
              ...state.inspectedFaultParts,
              [faultId]: [...prev, partId],
            },
          };
        }),

      markFaultSolved: (faultId, badgeId) =>
        set((state) => ({
          solvedFaults: state.solvedFaults.includes(faultId)
            ? state.solvedFaults
            : [...state.solvedFaults, faultId],
          earnedBadges: state.earnedBadges.includes(badgeId)
            ? state.earnedBadges
            : [...state.earnedBadges, badgeId],
        })),

      recordPrediction: (correct) =>
        set((state) => {
          const nextStreak = correct ? state.predictStreak + 1 : 0;
          return {
            predictStreak: nextStreak,
            predictBestStreak: Math.max(state.predictBestStreak, nextStreak),
            predictCorrectCount: state.predictCorrectCount + (correct ? 1 : 0),
            predictTotalCount: state.predictTotalCount + 1,
          };
        }),

      answerLayerQuestion: (layerNumber, questionId, optionIndex, layerComplete) =>
        set((state) => {
          const badgeId = `osi-layer-${layerNumber}`;
          const nextCompleted =
            layerComplete && !state.completedLayers.includes(layerNumber)
              ? [...state.completedLayers, layerNumber]
              : state.completedLayers;
          const nextBadges =
            layerComplete && !state.earnedBadges.includes(badgeId)
              ? [...state.earnedBadges, badgeId]
              : state.earnedBadges;
          return {
            layerQuizAnswers: {
              ...state.layerQuizAnswers,
              [questionId]: optionIndex,
            },
            completedLayers: nextCompleted,
            earnedBadges: nextBadges,
          };
        }),

      markLayerSortSolved: (itemId) =>
        set((state) => {
          const nextSolved = state.layerSortSolved.includes(itemId)
            ? state.layerSortSolved
            : [...state.layerSortSolved, itemId];
          const nextBadges =
            nextSolved.length >= 8 && !state.earnedBadges.includes('osi-device-sorter')
              ? [...state.earnedBadges, 'osi-device-sorter']
              : state.earnedBadges;
          return {
            layerSortSolved: nextSolved,
            earnedBadges: nextBadges,
          };
        }),

      markLayerTicketSolved: (ticketId) =>
        set((state) => {
          const nextSolved = state.layerTicketsSolved.includes(ticketId)
            ? state.layerTicketsSolved
            : [...state.layerTicketsSolved, ticketId];
          const nextBadges =
            nextSolved.length >= 5 && !state.earnedBadges.includes('osi-layer-detective')
              ? [...state.earnedBadges, 'osi-layer-detective']
              : state.earnedBadges;
          return {
            layerTicketsSolved: nextSolved,
            earnedBadges: nextBadges,
          };
        }),

      resetProgress: () =>
        set({
          lessonQuizAnswers: {},
          completedLessons: [],
          tryItCompleted: [],
          inspectedFaultParts: {},
          solvedFaults: [],
          earnedBadges: [],
          predictStreak: 0,
          predictBestStreak: 0,
          predictCorrectCount: 0,
          predictTotalCount: 0,
          layerQuizAnswers: {},
          completedLayers: [],
          layerSortSolved: [],
          layerTicketsSolved: [],
        }),
    }),
    {
      name: 'netanatomy-learn-progress-v1',
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
