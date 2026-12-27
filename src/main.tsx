import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { LocaleProvider } from './i18n';
import { restoreTravelSave, TRAVEL_SAVE_STORAGE_KEY } from './travel/saveMirror';
import './styles.css';
import './fonts.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('앱을 시작할 화면을 찾지 못했어요.');
}

const localStore = (() => { try { return window.localStorage; } catch { return null; } })();

// Put the IndexedDB copy of the journey back before any screen reads the save.
void restoreTravelSave(TRAVEL_SAVE_STORAGE_KEY, localStore).finally(() => {
  createRoot(root).render(
    <StrictMode>
      <LocaleProvider><App /></LocaleProvider>
    </StrictMode>,
  );
});
