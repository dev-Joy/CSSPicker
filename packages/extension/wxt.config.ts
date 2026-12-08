import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';
import { LOCAL_MATCHES } from './lib/constants';

// spec §6.7 / A-11: debugger 는 필수 permissions(Chrome 은 optional 선언 불가). attach·사용 로직은 ② 소유.
// A-12: storage 는 페어링(chrome.storage.session) 저장에 필수.
export default defineConfig({
  outDir: 'output',
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'CSSPicker',
    action: { default_title: 'CSSPicker' },
    permissions: ['sidePanel', 'activeTab', 'debugger', 'storage'],
    host_permissions: [...LOCAL_MATCHES],
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
});
