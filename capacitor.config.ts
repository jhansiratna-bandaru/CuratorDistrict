import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.lovable.d7502dcbe44842a298644f5b5865362d',
  appName: 'clever-deal-hunt',
  webDir: 'dist',
  // Preview only. Store builds must bundle dist and must not load the sandbox.
  ...(process.env.CAPACITOR_BUILD_MODE === 'release' ? {} : {
    server: {
      url: 'https://d7502dcb-e448-42a2-9864-4f5b5865362d.lovableproject.com?forceHideBadge=true',
      cleartext: true,
    },
  }),
};

export default config;
