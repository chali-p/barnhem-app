import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  const cleanEnv = (val?: string): string => {
    if (!val) return '';
    const trimmed = val.trim().replace(/^["']|["']$/g, '').trim();
    if (
      !trimmed ||
      trimmed === 'MY_EXTERNAL_SUPABASE_ANON_KEY' ||
      trimmed === 'EXTERNAL_SUPABASE_ANON_KEY' ||
      trimmed === 'YOUR_SUPABASE_ANON_KEY' ||
      trimmed === 'MY_BARNHEM_STORAGE_BUCKET' ||
      trimmed.startsWith('MISSING_SECRET')
    ) {
      return '';
    }
    return trimmed;
  };

  const viteUrl = cleanEnv(env.VITE_SUPABASE_URL) || cleanEnv(env.NEXT_PUBLIC_SUPABASE_URL);
  const viteKey = cleanEnv(env.VITE_SUPABASE_ANON_KEY) || cleanEnv(env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const extUrl = cleanEnv(env.SUPABASE_URL);
  const extKey =
    cleanEnv(env.VITE_EXTERNAL_SUPABASE_ANON_KEY) ||
    cleanEnv(env.EXTERNAL_SUPABASE_ANON_KEY) ||
    cleanEnv(env.SUPABASE_ANON_KEY);

  // Prefer matching URL + Key pair (VITE_* first when both are set, otherwise external/fallback)
  const supabaseUrl =
    (viteUrl && viteKey ? viteUrl : '') ||
    viteUrl ||
    extUrl ||
    'https://wtlrernwqtggihdysgkp.supabase.co';
  const supabaseAnonKey =
    (viteUrl && viteKey ? viteKey : '') ||
    extKey ||
    viteKey ||
    '';

  const supabaseStorageBucket =
    cleanEnv(env.VITE_SUPABASE_STORAGE_BUCKET) ||
    cleanEnv(env.VITE_BARNHEM_STORAGE_BUCKET) ||
    cleanEnv(env.BARNHEM_STORAGE_BUCKET) ||
    cleanEnv(env.SUPABASE_STORAGE_BUCKET) ||
    'barnhem-uploads';

  return {
    define: {
      __SUPABASE_URL__: JSON.stringify(supabaseUrl),
      __SUPABASE_ANON_KEY__: JSON.stringify(supabaseAnonKey),
      __SUPABASE_STORAGE_BUCKET__: JSON.stringify(supabaseStorageBucket),
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
