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

  latestValueRef.current = value;

  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    if (contextRef.current !== contextKey) {
      contextRef.current = contextKey;
      isFirstRunRef.current = true;
      setIsSaving(false);
      setLastSaved(null);
    }
  }, [contextKey]);

  const triggerSaveNow = async () => {
    setIsSaving(true);
    const snapshot = latestValueRef.current;
    const saveContext = contextRef.current;
    try {
      await onSaveRef.current(snapshot);
      if (contextRef.current === saveContext) {
        committedValueRef.current = snapshot;
        setLastSaved(new Date());
      }
    } catch (error) {
      if (onErrorRef.current) onErrorRef.current(error);
      throw error;
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    if (!enabled) return;

    if (isFirstRunRef.current) {
      isFirstRunRef.current = false;
      committedValueRef.current = value;
      return;
    }

    setIsSaving(true);

    const saveContext = contextRef.current;
    const timeoutId = window.setTimeout(async () => {
      try {
        await onSaveRef.current(value);
        if (contextRef.current === saveContext) {
          committedValueRef.current = value;
          setLastSaved(new Date());
        }
      } catch (error) {
        if (onErrorRef.current) onErrorRef.current(error);
      } finally {
        setIsSaving(false);
      }
    }, delay);

    return () => window.clearTimeout(timeoutId);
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
