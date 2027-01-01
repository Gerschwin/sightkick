import { useEffect, useRef, useState } from 'react';
import { saveDefault, saveValue } from '../services/personal-storage';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);

    return raw !== null ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function usePersisted<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => load(key, fallback));
  const initialRef = useRef(value);

  useEffect(() => {
    if (value === initialRef.current && localStorage.getItem(key) === null) {
      saveDefault(key, value);
    } else {
      saveValue(key, value);
    }
  }, [key, value]);

  return [value, setValue] as const;
}
