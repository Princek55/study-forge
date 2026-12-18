# STUDYFORGE Supabase Backend Setup

## 1. Apply Database Schema & Strict Row Level Security (RLS)
1. Open your Supabase Dashboard → **SQL Editor**.
2. Paste the full contents of [`migrations/001_studyforge_cloud_schema.sql`](./migrations/001_studyforge_cloud_schema.sql) and click **Run**.
3. This creates:
   - Multi-user profile, subscription plan, and usage-limit tables (`user_profiles`, `subscription_plans`, `user_subscriptions`, `usage_limits`).
   - All cloud-synced study tables (`subjects`, `topics`, `study_plans`, `study_sessions`, `revisions`, `exams`, `topic_notes`, `ai_conversations`, `ai_messages`, `quiz_sessions`, `quiz_questions`, `weekly_reports`, `user_settings`).
   - Strict `auth.uid() = user_id` RLS policies on every table.
   - Automatic `on_auth_user_created` provisioning trigger.
   - Realtime publication entries for instant Windows ↔ Android sync.

## 2. Configure Auth Redirect URLs
In Supabase Dashboard → **Authentication → URL Configuration**, add:
- **Site URL**: `studyforge://auth/callback`
- **Additional Redirect URLs**:
  - `com.studyforge.app://auth/callback`
  - `studyforge://auth/callback`
  - `http://localhost:5173` (development)

### OAuth Providers: Google & GitHub Sign-In
In Supabase Dashboard → **Authentication → Providers**, enable the providers you want:
- **Google**: Enable Google, create OAuth 2.0 credentials in Google Cloud Console, add `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback` as the Authorized Redirect URI, and paste the Client ID & Client Secret into Supabase.
- **GitHub**: Enable GitHub, create a GitHub OAuth App (Settings → Developer settings → OAuth Apps), set **Authorization callback URL** to `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`, and paste the Client ID & Client Secret into Supabase.

## 3. Configure Client `.env` (Public Keys Only)
Copy `.env.example` to `.env` and fill in your **Project URL** and **Anon / Publishable Key** from **Project Settings → API**:
```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_OR_PUBLISHABLE_KEY
```
> **Never** place `SUPABASE_SERVICE_ROLE_KEY` in `.env` or any client code.

## 4. Optional: Backend-Managed AI Proxy
Deploy [`functions/ai-proxy/index.ts`](./functions/ai-proxy/index.ts) via Supabase CLI if you want server-managed AI API keys and plan quota enforcement:
```bash
supabase functions deploy ai-proxy
supabase secrets set GEMINI_API_KEY=... OPENAI_API_KEY=... ANTHROPIC_API_KEY=...
```
