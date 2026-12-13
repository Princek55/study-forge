/// <reference types="vite/client" />
import type { StudyForgeApi } from '../shared/ipc';

declare global {
  interface Window {
    studyforge: StudyForgeApi;
  }
}

export {};
