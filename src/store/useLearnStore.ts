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
  answerLessonQuestion: (
    lesson: LessonData,
    questionId: string,
    optionIndex: number,
  ) => void;
  markTryItDone: (lessonId: string) => void;
  markFaultPartInspected: (faultId: string, partId: string) => void;
  markFaultSolved: (faultId: string, badgeId: string) => void;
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

      resetProgress: () =>
        set({
          lessonQuizAnswers: {},
          completedLessons: [],
          tryItCompleted: [],
          inspectedFaultParts: {},
          solvedFaults: [],
          earnedBadges: [],
        }),
    }),
    {
      name: 'netanatomy-learn-progress-v1',
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
