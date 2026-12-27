// Builds the web preview (dist/). PayPal's public client ID is shared on Vercel as
// NEXT_PUBLIC_PAYPAL_CLIENT_ID, but Expo only builds EXPO_PUBLIC_ variables into the app, so it is
// passed on under that name. Without either one the app builds exactly as before (demo payment).
import { spawnSync } from 'node:child_process';

const env = { ...process.env };
if (!env.EXPO_PUBLIC_PAYPAL_CLIENT_ID && env.NEXT_PUBLIC_PAYPAL_CLIENT_ID) {
  env.EXPO_PUBLIC_PAYPAL_CLIENT_ID = env.NEXT_PUBLIC_PAYPAL_CLIENT_ID;
}
console.log(`PayPal (test sandbox) ${env.EXPO_PUBLIC_PAYPAL_CLIENT_ID ? 'on' : 'off: no client ID set'}`);
const run = spawnSync('npx', ['expo', 'export', '-p', 'web'], {
  stdio: 'inherit',
  env,
  shell: process.platform === 'win32',
});
process.exit(run.status ?? 1);
