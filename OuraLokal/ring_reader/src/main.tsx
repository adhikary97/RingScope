import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { harnessStart } from './debugBridge';

void harnessStart();

function merke(quelle: string, err: unknown): void {
  try {
    const e = err as { message?: string; stack?: string } | undefined;
    const rec = `[${new Date().toISOString()}] ${quelle}: ${e?.message ?? String(err)}\n${e?.stack ?? ''}`;
    localStorage.setItem('oura_last_error', rec);
  } catch {  }
}
window.addEventListener('error', (ev) => merke('window.error', ev.error ?? ev.message));
window.addEventListener('unhandledrejection', (ev) => merke('unhandledrejection', ev.reason));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary label="App" full>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
