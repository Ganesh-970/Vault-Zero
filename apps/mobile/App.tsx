// VaultZero Phase 3 — Native Android & iOS Shell (Expo React Native)
// Provides optional Face ID / Fingerprint biometric lock + native background Auto-Sync bridge.

import React, { useEffect, useRef, useState } from 'react';
import { SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import * as LocalAuthentication from 'expo-local-authentication';
import {
  getAutoSyncConfig,
  saveAutoSyncConfig,
  type MobileAutoSyncConfig,
} from './src/autoSyncTask';

// Replace with your free Cloudflare Pages / GitHub Pages URL after deploying apps/web
const VAULTZERO_WEB_URL = 'https://ganesh-970.github.io/Vault-Zero/';

export default function App() {
  const webviewRef = useRef<WebView>(null);
  const [unlocked, setUnlocked] = useState(true);
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  useEffect(() => {
    LocalAuthentication.hasHardwareAsync().then((has) => {
      setBiometricAvailable(has);
    });
    // Ensure Auto-Sync starts strictly OFF on fresh install
    getAutoSyncConfig().catch(() => {});
  }, []);

  const handleBiometricUnlock = async () => {
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock VaultZero',
      fallbackLabel: 'Use passcode',
    });
    if (res.success) setUnlocked(true);
  };

  const handleWebMessage = async (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as {
        type: string;
        payload?: MobileAutoSyncConfig;
      };
      if (msg.type === 'SET_AUTOSYNC_CONFIG' && msg.payload) {
        await saveAutoSyncConfig(msg.payload);
      } else if (msg.type === 'LOCK_APP' && biometricAvailable) {
        setUnlocked(false);
      }
    } catch {
      // Ignore unrelated WebView messages
    }
  };

  if (!unlocked) {
    return (
      <SafeAreaView style={styles.lockContainer}>
        <View style={styles.lockCard}>
          <Text style={styles.brand}>VaultZero</Text>
          <Text style={styles.subtitle}>Encrypted vault locked</Text>
          <TouchableOpacity style={styles.button} onPress={handleBiometricUnlock}>
            <Text style={styles.buttonText}>Unlock with Biometrics</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <WebView
        ref={webviewRef}
        source={{ uri: VAULTZERO_WEB_URL }}
        onMessage={handleWebMessage}
        javaScriptEnabled
        domStorageEnabled
        allowsBackForwardNavigationGestures
        style={styles.webview}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#09090B' },
  webview: { flex: 1, backgroundColor: '#09090B' },
  lockContainer: {
    flex: 1,
    backgroundColor: '#09090B',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  lockCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#111114',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 28,
    alignItems: 'center',
  },
  brand: { color: '#F4F4F5', fontSize: 24, fontWeight: '600', marginBottom: 6 },
  subtitle: { color: '#A1A1AA', fontSize: 14, marginBottom: 24 },
  button: {
    width: '100%',
    height: 46,
    borderRadius: 12,
    backgroundColor: '#F4F4F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: '#09090B', fontWeight: '600', fontSize: 15 },
});
