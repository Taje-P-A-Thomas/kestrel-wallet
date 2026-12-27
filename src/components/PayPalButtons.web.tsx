// PayPal's own buttons (test sandbox), drawn on the web only. The phone apps open the web
// preview's PayPal page instead (see PayPalButtons.tsx and app/paypal-checkout.tsx).
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { capturedOrderId, paypalClientId, paypalOrder, paypalSdkUrl } from '../lib/paypal';
import { colors } from '../lib/theme';
import type { PayPalButtonsProps } from './PayPalButtons';

declare global {
  interface Window {
    paypal?: any;
  }
}

let sdk: Promise<any> | null = null;

function loadSdk(): Promise<any> {
  if (window.paypal) return Promise.resolve(window.paypal);
  if (!sdk) {
    sdk = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = paypalSdkUrl(paypalClientId());
      s.async = true;
      s.dataset.paypalSdk = 'app';
      s.onload = () => (window.paypal ? resolve(window.paypal) : reject(new Error('PayPal SDK missing')));
      s.onerror = () => reject(new Error('PayPal SDK failed to load'));
      document.head.appendChild(s);
    }).catch((e) => {
      sdk = null;
      document.querySelector('script[data-paypal-sdk]')?.remove();
      throw e;
    });
  }
  return sdk;
}

export default function PayPalButtons({
  usd,
  description,
  paymentRef,
  beforeCreate,
  onPaid,
  onError,
  onCancel,
}: PayPalButtonsProps) {
  const box = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const cb = useRef({ usd, description, paymentRef, beforeCreate, onPaid, onError, onCancel });
  // PayPal keeps the callbacks from its first render, so they read the latest props through this ref.
  useEffect(() => {
    cb.current = { usd, description, paymentRef, beforeCreate, onPaid, onError, onCancel };
  });

  useEffect(() => {
    let buttons: any = null;
    let alive = true;
    let stopped = false;
    let sent = { usd: 0, ref: '' };
    loadSdk()
      .then((paypal) => {
        if (!alive || !box.current) return;
        buttons = paypal.Buttons({
          style: { shape: 'pill', layout: 'vertical', label: 'paypal', height: 48, tagline: false },
          createOrder: async (_data: unknown, actions: any) => {
            stopped = false;
            const go = cb.current.beforeCreate ? await cb.current.beforeCreate() : true;
            if (!go) {
              stopped = true;
              throw new Error('stopped');
            }
            sent = { usd: cb.current.usd, ref: cb.current.paymentRef };
            return actions.order.create(paypalOrder(cb.current.description, sent.usd, sent.ref));
          },
          onApprove: async (_data: unknown, actions: any) => {
            const details = await actions.order.capture();
            const orderId = capturedOrderId(details);
            if (!orderId) throw new Error('Capture not completed');
            await cb.current.onPaid(orderId, sent.usd, sent.ref);
          },
          onCancel: () => cb.current.onCancel?.(),
          onError: () => {
            if (!stopped) cb.current.onError?.();
          },
        });
        return buttons.render(box.current).then(() => alive && setStatus('ready'));
      })
      .catch(() => alive && setStatus('failed'));
    return () => {
      alive = false;
      try {
        buttons?.close?.();
      } catch {}
    };
  }, []);

  return (
    <View>
      {status === 'loading' ? (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.textDim, paddingVertical: 10 }}>
          Loading PayPal…
        </Text>
      ) : null}
      {status === 'failed' ? (
        <Text style={{ color: colors.red, paddingVertical: 10 }}>
          PayPal didn't load. Check your connection, or use the demo debit card instead.
        </Text>
      ) : null}
      <div ref={box} data-testid="paypal-buttons" style={{ minHeight: status === 'ready' ? 0 : 1 }} />
    </View>
  );
}
