# STUDYFORGE — AI Personal Study Companion

STUDYFORGE is an offline-first Windows desktop application built with **Electron + React + TypeScript + SQLite** designed for disciplined, single-user study execution.

## Features

- **Main Dashboard**: Today's tasks, completed/pending counts, total study time, overdue & upcoming revisions, weekly chart, subject progress, study streak, and exam countdowns.
- **Subject & Topic Management**: Unlimited subjects with dedicated subject dashboards, priorities, estimated vs actual minutes, custom deadlines, and drag/button ordering.
- **Smart Study Timer & Pomodoro**: Individual topic countdowns with state persisted in SQLite across restarts, customizable Pomodoro phases, and a strict post-expiry completion/extension modal (extension unlocks only after reaching `00:00`).
- **Focus Mode (45Hz)**: Minimal distraction-free workspace with locally synthesized Web Audio 45Hz binaural beats (200Hz L / 245Hz R), off by default, with play/pause/mute/volume controls and headphones reminder.
- **Spaced Repetition Engine (`+3d → +7d → +30d`)**: Automatic milestone generation upon topic completion, persistent overdue tracking (never silently skipped), explicit rescheduling, in-app badges, and Windows desktop notifications.
- **AI Study Assistant & Active Recall**: Supports Google Gemini, OpenAI, Anthropic Claude, and custom OpenAI-compatible endpoints (e.g., local Ollama). Includes English & Hinglish explanations, short notes, chapter summaries, daily plans, answer-first MCQ/short-answer quizzes, mistake explanations, and weak-concept revision recommendations.
- **Analytics & Exam Planner**: 364-day GitHub-style study consistency heatmap with clickable Day Inspector, Weekly AI Performance Reports, exam countdowns, readiness indicators, missed-topic recovery planner, global `Ctrl+K` search, and CSV export.

## Security & Architecture

- **Windows DPAPI Encryption**: API keys are encrypted locally using `electron.safeStorage` and stored in `userData/vault.json`. Decrypted keys never leave the Electron main process.
- **Process Isolation**: Renderer runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and strict Zod validation on all IPC handlers.
- **Local SQLite Storage**: Uses native `node:sqlite` (`DatabaseSync`) in WAL mode with versioned SQL migrations (`electron/db/migrations/`).

## Development Setup

```powershell
# 1. Install dependencies
npm install

# 2. Run automated unit & integration tests
npm test

# 3. Typecheck renderer and Electron main process
npm run typecheck

# 4. Run in development mode (Vite + Electron)
npm run dev:electron
```

## Building the Windows Installer (`.exe`)

```powershell
npm run dist:win
```

The NSIS installer (`STUDYFORGE-Setup-1.0.0.exe`) is generated in the `release/` directory. Double-click it on Windows to install STUDYFORGE with Start Menu and Desktop shortcuts.
