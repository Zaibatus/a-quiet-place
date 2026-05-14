import { defineManifest } from '@crxjs/vite-plugin';

export default defineManifest({
  manifest_version: 3,
  name: 'A Quiet Place',
  version: '0.1.0',
  description: 'Send any Substack article to your Kindle as a beautiful book.',
  action: {
    default_popup: 'src/popup/index.html',
    default_title: 'Send to Kindle',
    default_icon: {
      '16': 'public/icons/icon16.png',
      '32': 'public/icons/icon32.png',
      '48': 'public/icons/icon48.png',
      '128': 'public/icons/icon128.png',
    },
  },
  options_page: 'src/options/index.html',
  background: {
    service_worker: 'src/background/service_worker.ts',
    type: 'module',
  },
  permissions: ['activeTab', 'storage', 'alarms'],
  host_permissions: [],
  commands: {
    _execute_action: {
      suggested_key: {
        mac: 'Command+Shift+K',
        default: 'Alt+K',
      },
      description: 'Send current tab to Kindle',
    },
  },
  icons: {
    '16': 'public/icons/icon16.png',
    '32': 'public/icons/icon32.png',
    '48': 'public/icons/icon48.png',
    '128': 'public/icons/icon128.png',
  },
});
