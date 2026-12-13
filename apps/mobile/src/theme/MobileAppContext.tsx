import React, { createContext, useContext, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import {
  QUICK_COMMERCE_THEME,
  type NightbiteThemePalette,
} from '@nightbite/design-tokens';
import type { CartItemInput, ThemeMode } from '@nightbite/domain-types';

interface MobileAppContextValue {
  themeMode: ThemeMode;
  setThemeMode: (next: ThemeMode) => void;
  palette: NightbiteThemePalette;
  selectedCampus: string;
  selectedHostel: string;
  setSelectedHostel: (h: string) => void;
  cart: CartItemInput[];
  addItem: (item: CartItemInput) => void;
  saveAccessToken: (token: string) => Promise<void>;
  clearAccessToken: () => Promise<void>;
}

const MobileContext = createContext<MobileAppContextValue | null>(null);
const TOKEN_KEY = 'nightbite_auth_access_token';

export function MobileAppProvider({ children }: { children: React.ReactNode }) {
  const [themeMode, setThemeMode] = useState<ThemeMode>('modern');
  const [selectedCampus] = useState('LPU Main Campus');
  const [selectedHostel, setSelectedHostel] = useState('BH13 Gate');
  const [cart, setCart] = useState<CartItemInput[]>([]);

  const palette = QUICK_COMMERCE_THEME;

  const addItem = (item: CartItemInput) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.variantId === item.variantId);
      if (idx >= 0) {
        return prev.map((i, k) => (k === idx ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [...prev, item];
    });
  };

  // Credentials stored strictly in Keystore-backed expo-secure-store (never AsyncStorage)
  const saveAccessToken = async (token: string) => {
    await SecureStore.setItemAsync(TOKEN_KEY, token, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  };

  const clearAccessToken = async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  };

  useEffect(() => {
    // Minimal startup check without exposing tokens in logs
  }, []);

  return (
    <MobileContext.Provider
      value={{
        themeMode,
        setThemeMode,
        palette,
        selectedCampus,
        selectedHostel,
        setSelectedHostel,
        cart,
        addItem,
        saveAccessToken,
        clearAccessToken,
      }}
    >
      {children}
    </MobileContext.Provider>
  );
}

export function useMobileApp() {
  const ctx = useContext(MobileContext);
  if (!ctx) throw new Error('useMobileApp must be inside MobileAppProvider');
  return ctx;
}
