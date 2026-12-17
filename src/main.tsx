import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { initAndroidStudyForgeBridge } from './mobile/androidBridge';
import './styles/theme.css';

async function bootstrap() {
  const rootEl = document.getElementById('root')!;
  const root = ReactDOM.createRoot(rootEl);

  if (!window.studyforge) {
    root.render(
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#0C0E14] text-[#E6E8F0]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#7C5CFC] border-t-transparent" />
        <p className="mt-3 text-xs text-[#8C95AD]">Initializing STUDYFORGE local database...</p>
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
