"use client";

import { useEffect, useRef, useState } from "react";

interface UseDebouncedAutoSaveOptions<T> {
  value: T;
  enabled: boolean;
  contextKey?: string | number;
  delay?: number;
  onSave: (value: T) => Promise<void> | void;
  onError?: (error: unknown) => void;
}

export function useDebouncedAutoSave<T>({
  value,
  enabled,
  contextKey = "default",
  delay = 600,
  onSave,
  onError,
}: UseDebouncedAutoSaveOptions<T>) {
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  const isFirstRunRef = useRef(true);
  const contextRef = useRef<string | number>(contextKey);
  const onSaveRef = useRef(onSave);
  const onErrorRef = useRef(onError);
  const latestValueRef = useRef(value);
  const committedValueRef = useRef(value);
  const timeoutRef = useRef<number | null>(null);
  const saveSeqRef = useRef(0);

  latestValueRef.current = value;

  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    if (contextRef.current !== contextKey) {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      contextRef.current = contextKey;
      isFirstRunRef.current = true;
      setIsSaving(false);
      setLastSaved(null);
    }
  }, [contextKey]);

  const triggerSaveNow = async () => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    const seq = ++saveSeqRef.current;
    setIsSaving(true);
    const snapshot = latestValueRef.current;
    const saveContext = contextRef.current;
    try {
      await onSaveRef.current(snapshot);
      if (contextRef.current === saveContext && saveSeqRef.current === seq) {
        committedValueRef.current = snapshot;
        setLastSaved(new Date());
      }
    } catch (error) {
      if (onErrorRef.current) onErrorRef.current(error);
      throw error;
    } finally {
      if (saveSeqRef.current === seq) {
        setIsSaving(false);
      }
    }
  };

  useEffect(() => {
    if (!enabled) {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      setIsSaving(false);
      return;
    }

    if (isFirstRunRef.current) {
      isFirstRunRef.current = false;
      committedValueRef.current = value;
      return;
    }

    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
    }

    setIsSaving(true);

    const saveContext = contextRef.current;
    const seq = ++saveSeqRef.current;
    const timeoutId = window.setTimeout(async () => {
      timeoutRef.current = null;
      try {
        await onSaveRef.current(value);
        if (contextRef.current === saveContext && saveSeqRef.current === seq) {
          committedValueRef.current = value;
          setLastSaved(new Date());
        }
      } catch (error) {
        if (onErrorRef.current) onErrorRef.current(error);
      } finally {
        if (saveSeqRef.current === seq) {
          setIsSaving(false);
        }
      }
    }, delay);
    timeoutRef.current = timeoutId;

    return () => {
      if (timeoutRef.current === timeoutId) {
        window.clearTimeout(timeoutId);
        timeoutRef.current = null;
      }
    };
  }, [value, enabled, delay, contextKey]);

  // Flush pending changes before page unload
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (enabled && !isFirstRunRef.current && latestValueRef.current !== committedValueRef.current) {
        void Promise.resolve().then(() => onSaveRef.current(latestValueRef.current))
          .catch((error) => onErrorRef.current?.(error));
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [enabled]);

  return { isSaving, lastSaved, triggerSaveNow };
}
