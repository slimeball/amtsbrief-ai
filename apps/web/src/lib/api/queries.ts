"use client";

import type { ExplainLang, LetterDetailDto, LetterStatus } from "@amtsbrief/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";
import { ApiRequestError, isSessionExpired } from "./errors";

export const LETTER_POLL_INTERVAL_MS = 2000;
export const EXPLANATION_POLL_INTERVAL_MS = 1500;

export const queryKeys = {
  me: ["me"] as const,
  letters: ["letters"] as const,
  letter: (id: string) => ["letters", id] as const,
  explanation: (id: string, lang: ExplainLang) => ["letters", id, "explanations", lang] as const,
};

export function isTerminalStatus(status: LetterStatus): boolean {
  return status === "READY" || status === "FAILED";
}

/** Current user, or null when signed out (401). */
export function useMe() {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: async ({ signal }) => {
      try {
        return await api.me(signal);
      } catch (error) {
        if (error instanceof ApiRequestError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 60_000,
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.login,
    onSuccess: (user) => {
      qc.removeQueries({ queryKey: queryKeys.letters });
      qc.setQueryData(queryKeys.me, user);
    },
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.register,
    onSuccess: (user) => {
      qc.removeQueries({ queryKey: queryKeys.letters });
      qc.setQueryData(queryKeys.me, user);
    },
  });
}

/**
 * Signs out. A failed request is surfaced (the user stays signed in and can retry) instead of
 * pretending success; a 401 means the session is already gone, which is the goal anyway.
 */
export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      try {
        await api.logout();
      } catch (error) {
        if (!isSessionExpired(error)) throw error;
      }
    },
    onSuccess: () => {
      qc.removeQueries({ queryKey: queryKeys.letters });
      qc.setQueryData(queryKeys.me, null);
    },
  });
}

export function useLetters() {
  return useInfiniteQuery({
    queryKey: queryKeys.letters,
    queryFn: ({ pageParam, signal }) => api.listLetters({ cursor: pageParam, limit: 20 }, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    // Keep list statuses fresh while anything is still processing.
    refetchInterval: (query) =>
      query.state.data?.pages.some((p) => p.items.some((l) => !isTerminalStatus(l.status)))
        ? LETTER_POLL_INTERVAL_MS
        : false,
  });
}

/** Letter detail; polls every 2 s until READY/FAILED (docs/api.md). */
export function useLetter(id: string) {
  return useQuery({
    queryKey: queryKeys.letter(id),
    queryFn: ({ signal }) => api.getLetter(id, signal),
    refetchInterval: (query) => {
      const data: LetterDetailDto | undefined = query.state.data;
      return data && isTerminalStatus(data.status) ? false : LETTER_POLL_INTERVAL_MS;
    },
    retry: (count, error) =>
      !(error instanceof ApiRequestError && error.status === 404) && count < 2,
  });
}

/** Explanation per language; polls while the API answers 202 GENERATING. Cached per language (AC5.2). */
export function useExplanation(id: string, lang: ExplainLang, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.explanation(id, lang),
    queryFn: ({ signal }) => api.getExplanation(id, lang, signal),
    enabled,
    staleTime: Infinity,
    refetchInterval: (query) =>
      query.state.data?.state === "generating" ? EXPLANATION_POLL_INTERVAL_MS : false,
  });
}

export function useUploadLetter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ file, explainLang }: { file: File; explainLang?: ExplainLang }) =>
      api.uploadLetter(file, explainLang),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.letters }),
  });
}

export function useDeleteLetter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.deleteLetter,
    onSuccess: (_void, id) => {
      qc.removeQueries({ queryKey: queryKeys.letter(id) });
      return qc.invalidateQueries({ queryKey: queryKeys.letters });
    },
  });
}
