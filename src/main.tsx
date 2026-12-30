import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { initAndroidStudyForgeBridge } from './mobile/androidBridge';
import { registerOfflineServiceWorker } from './services/offlineCache';
import './styles/theme.css';

async function bootstrap() {
  registerOfflineServiceWorker();

  const rootEl = document.getElementById('root')!;
  const root = ReactDOM.createRoot(rootEl);

  if (!window.studyforge) {
    root.render(
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#F4F9FE] text-[#0F2338]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#0284C7] border-t-transparent" />
        <p className="mt-3 text-xs font-medium text-[#526B84]">
          Loading STUDYFORGE workspace...
        </p>
      </div>
    );
    window.studyforge = await initAndroidStudyForgeBridge();
  }

  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

void bootstrap();
