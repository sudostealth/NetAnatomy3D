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
  answerLessonQuestion: (
    lesson: LessonData,
    questionId: string,
    optionIndex: number,
  ) => void;
  markTryItDone: (lessonId: string) => void;
  markFaultPartInspected: (faultId: string, partId: string) => void;
  markFaultSolved: (faultId: string, badgeId: string) => void;
  recordPrediction: (correct: boolean) => void;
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
        }),
    }),
    {
      name: 'netanatomy-learn-progress-v1',
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
