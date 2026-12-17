// Supabase Edge Function: ai-proxy
// Keeps backend AI provider API keys secure on the server and enforces per-user auth + usage limits.
// Deploy with: supabase functions deploy ai-proxy
// Secrets: supabase secrets set GEMINI_API_KEY=... OPENAI_API_KEY=... ANTHROPIC_API_KEY=...

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface ProxyBody {
  provider: 'gemini' | 'openai' | 'anthropic';
  model: string;
  systemPrompt: string;
  userPrompt: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  temperature?: number;
  jsonMode?: boolean;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    // Verify user JWT with anon client
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check subscription & monthly usage limit using service role on the backend only
    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const now = new Date();
    const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
      .toISOString()
      .slice(0, 10);
    const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0))
      .toISOString()
      .slice(0, 10);

    const { data: sub } = await adminClient
      .from('user_subscriptions')
      .select('plan_id, subscription_plans(monthly_ai_requests_limit)')
      .eq('user_id', user.id)
      .maybeSingle();

    const limit =
      (sub as { subscription_plans?: { monthly_ai_requests_limit?: number } } | null)
        ?.subscription_plans?.monthly_ai_requests_limit ?? 100;

    const { data: usage } = await adminClient
      .from('usage_limits')
      .select('id, ai_requests_used')
      .eq('user_id', user.id)
      .eq('period_start', periodStart)
      .maybeSingle();

    const used = usage?.ai_requests_used ?? 0;
    if (used >= limit) {
      return new Response(JSON.stringify({ error: 'Monthly AI quota reached for your plan.' }), {
        status: 429,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = (await req.json()) as ProxyBody;
    let text = '';

    if (body.provider === 'gemini') {
      const apiKey = Deno.env.get('GEMINI_API_KEY');
      if (!apiKey) throw new Error('Server GEMINI_API_KEY not configured');
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(body.model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: body.systemPrompt }] },
            contents: [
              ...(body.history ?? []).map((m) => ({
                role: m.role === 'assistant' ? 'model' : 'user',
                parts: [{ text: m.content }],
              })),
              { role: 'user', parts: [{ text: body.userPrompt }] },
            ],
            generationConfig: {
              temperature: body.temperature ?? 0.4,
              ...(body.jsonMode ? { responseMimeType: 'application/json' } : {}),
            },
          }),
        }
      );
      if (!res.ok) throw new Error(`Gemini error (${res.status})`);
      const data = await res.json();
      text = data.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
    } else if (body.provider === 'openai') {
      const apiKey = Deno.env.get('OPENAI_API_KEY');
      if (!apiKey) throw new Error('Server OPENAI_API_KEY not configured');
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: body.model,
          temperature: body.temperature ?? 0.4,
          messages: [
            { role: 'system', content: body.systemPrompt },
            ...(body.history ?? []),
            { role: 'user', content: body.userPrompt },
          ],
          ...(body.jsonMode ? { response_format: { type: 'json_object' } } : {}),
        }),
      });
      if (!res.ok) throw new Error(`OpenAI error (${res.status})`);
      const data = await res.json();
      text = data.choices?.[0]?.message?.content ?? '';
    } else if (body.provider === 'anthropic') {
      const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
      if (!apiKey) throw new Error('Server ANTHROPIC_API_KEY not configured');
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: body.model,
          max_tokens: 2048,
          temperature: body.temperature ?? 0.4,
          system: body.systemPrompt,
          messages: [...(body.history ?? []), { role: 'user', content: body.userPrompt }],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic error (${res.status})`);
      const data = await res.json();
      text = data.content?.map((c: { text?: string }) => c.text ?? '').join('') ?? '';
    } else {
      throw new Error('Unsupported managed provider');
    }

    await adminClient.from('usage_limits').upsert(
      {
        user_id: user.id,
        period_start: periodStart,
        period_end: periodEnd,
        ai_requests_used: used + 1,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,period_start' }
    );

    return new Response(JSON.stringify({ text }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected server error' }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
