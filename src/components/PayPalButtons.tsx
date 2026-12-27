// On the phone apps PayPal's buttons can't be drawn in the app, so nothing is drawn here: the
// checkout opens the web preview's PayPal page in the browser instead. The web version is
// PayPalButtons.web.tsx.

export type PayPalButtonsProps = {
  /** Amount in US dollars. */
  usd: number;
  description: string;
  /** This checkout's reference, saved on the PayPal order. */
  paymentRef: string;
  /** Runs before the PayPal order is created; return false to stop (e.g. an address is missing). */
  beforeCreate?: () => Promise<boolean> | boolean;
  /** Runs after PayPal completes the capture, with the amount and reference that were sent. */
  onPaid: (orderId: string, usd: number, ref: string) => Promise<void> | void;
  onError?: () => void;
  onCancel?: () => void;
};

export default function PayPalButtons(_props: PayPalButtonsProps) {
  return null;
}
