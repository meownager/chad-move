// chad-move summarize: turns a technician transcript into a fixed 6-field timecard JSON via Gemini.
// The Gemini key lives only in Supabase secrets (GEMINI_API_KEY); callers must be signed-in users.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SCHEMA = {
  type: "OBJECT",
  properties: {
    task: { type: "STRING" },
    asset_location: { type: "STRING" },
    actions: { type: "ARRAY", items: { type: "STRING" } },
    parts: { type: "ARRAY", items: { type: "STRING" } },
    duration: { type: "STRING" },
    follow_ups: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["task", "actions"],
};
const PROMPT =
  "Convert this field technician voice note into a timecard entry. Use ONLY facts stated in the note. " +
  "Leave a field empty if not stated. Never guess.\n\nNote:\n";

async function gemini(transcript: string) {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) throw new Error("GEMINI_API_KEY secret is not set");
  const model = Deno.env.get("GEMINI_MODEL") ?? "gemini-2.5-flash";
  const body = JSON.stringify({
    contents: [{ parts: [{ text: PROMPT + transcript }] }],
    generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: SCHEMA },
  });
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body,
    });
    if (r.ok) {
      const text = (await r.json())?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error("Empty response from model");
      return JSON.parse(text);
    }
    if (r.status !== 429 && r.status < 500) throw new Error(`Gemini ${r.status}: ${(await r.text()).slice(0, 200)}`);
    await new Promise((res) => setTimeout(res, 1500 * (attempt + 1)));
  }
  throw new Error("Gemini unavailable after retries");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const apikey = req.headers.get("apikey") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, apikey);
    const { data, error } = await sb.auth.getUser(token);
    if (error || !data?.user) return json({ error: "Sign in required" }, 401);

    const { transcript } = await req.json();
    if (typeof transcript !== "string" || !transcript.trim() || transcript.length > 20000)
      return json({ error: "transcript must be 1-20000 characters" }, 400);

    return json({ summary: await gemini(transcript.trim()) });
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
