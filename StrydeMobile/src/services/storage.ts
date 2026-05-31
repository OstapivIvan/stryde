import { Platform } from 'react-native';

// Lazy-load SecureStore only on native — avoids "requireOptionalNativeModule"
// crash in Expo Go when the native module isn't compiled into the runtime.
const getSecureStore = () => require('expo-secure-store') as typeof import('expo-secure-store');

export const storage = {
  getItemAsync: async (key: string): Promise<string | null> => {
    if (Platform.OS === 'web') {
      return localStorage.getItem(key);
    }
    try {
      return await getSecureStore().getItemAsync(key);
    } catch {
      return null;
    }
  },
  setItemAsync: async (key: string, value: string): Promise<void> => {
    if (Platform.OS === 'web') {
      localStorage.setItem(key, value);
      return;
    }
    try {
      await getSecureStore().setItemAsync(key, value);
    } catch {
      // fallback: ignore storage errors in dev/Expo Go
    }
  },
  deleteItemAsync: async (key: string): Promise<void> => {
    if (Platform.OS === 'web') {
      localStorage.removeItem(key);
      return;
    }
    try {
      await getSecureStore().deleteItemAsync(key);
    } catch {
      // ignore
    }
  },
};
