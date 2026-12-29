import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AccountProvider } from '../lib/account';
import { WalletProvider } from '../lib/store';
import { colors } from '../lib/theme';
import { LockGate } from '../components/LockGate';

export default function RootLayout() {
  // The web PayPal page a phone opens shows no wallet data, so it isn't behind the PIN.
  const open = usePathname() === '/paypal-checkout';
  return (
    <SafeAreaProvider>
      <WalletProvider>
        <AccountProvider>
          <StatusBar style="light" />
          <LockGate open={open}>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.bg },
                animation: 'slide_from_right',
              }}
            >
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="send" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="add" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="request" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="account" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
              <Stack.Screen name="admin" />
              <Stack.Screen name="tx/[id]" />
              <Stack.Screen name="paypal-checkout" />
              <Stack.Screen name="paypal-return" />
            </Stack>
          </LockGate>
        </AccountProvider>
      </WalletProvider>
    </SafeAreaProvider>
  );
}
