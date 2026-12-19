import "server-only";

interface AIResult {
  text: string;
  provider?: string;
  model?: string;
}

const TOTAL_TIMEOUT_MS = 25000;
const ATTEMPT_TIMEOUT_MS = 10000;

export async function callAI(
  prompt: string,
  systemPrompt?: string,
  meta?: { feature: string; preferredProvider?: string },
): Promise<AIResult> {
  const messages = [
    ...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []),
    { role: "user", content: prompt },
  ];
  const providers = [
    { name: "groq", key: process.env.GROQ_API_KEY, model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile", url: "https://api.groq.com/openai/v1/chat/completions" },
    { name: "openrouter", key: process.env.OPENROUTER_API_KEY, model: process.env.OPENROUTER_MODEL || "meta-llama/llama-3.3-70b-instruct", url: "https://openrouter.ai/api/v1/chat/completions" },
    { name: "gemini", key: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || "gemini-2.5-flash", url: "https://generativelanguage.googleapis.com/v1beta/models/" },
  ].filter(p => p.key);
  providers.sort((a,b) => Number(b.name === meta?.preferredProvider) - Number(a.name === meta?.preferredProvider));
  const deadline = Date.now() + TOTAL_TIMEOUT_MS;
  for (const p of providers) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(remaining, ATTEMPT_TIMEOUT_MS));
    try {
      const gemini = p.name === "gemini";
      const response = await fetch(gemini ? p.url + encodeURIComponent(p.model) + ":generateContent" : p.url, {
        method: "POST",
        headers: gemini
          ? { "Content-Type": "application/json", "x-goog-api-key": p.key! }
          : { "Content-Type": "application/json", Authorization: "Bearer " + p.key },
        body: JSON.stringify(gemini ? {
          ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 1024 },
        } : { model: p.model, messages, max_tokens: 1024, temperature: 0.7 }),
        signal: controller.signal,
      });
      if (!response.ok) {
        console.warn("AI provider HTTP failure", { provider: p.name, status: response.status });
        continue;
      }
      const data = await response.json();
      const text = gemini ? data.candidates?.[0]?.content?.parts?.[0]?.text : data.choices?.[0]?.message?.content;
      if (typeof text === "string" && text.trim()) return { text, provider: p.name, model: p.model };
      console.warn("AI provider returned empty output", { provider: p.name });
    } catch {
      console.warn("AI provider request failed", { provider: p.name, timeout: controller.signal.aborted });
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("AI service temporarily unavailable");
}
