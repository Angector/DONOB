const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" }
  });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  try {
    const apiKey = Deno.env.get("AI_API_KEY");
    const baseUrl = Deno.env.get("AI_BASE_URL");
    const model = Deno.env.get("AI_MODEL");
    if (!apiKey || !baseUrl || !model) {
      return jsonResponse({
        code: "AI_PROVIDER_NOT_CONFIGURED",
        error: "هنوز مدل هوش مصنوعی متصل نشده است. در Supabase فقط یک API سازگار با OpenAI و دارای سهمیه رایگان را پیکربندی کن. تا پیش از تنظیم کلید، هیچ درخواست پولی ارسال نمی‌شود."
      }, 503);
    }
    const body = await request.json();
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim().slice(0, 7000) : "";
    if (prompt.length < 3) return jsonResponse({ error: "درخواست پژوهشی خیلی کوتاه است." }, 400);
    const rawContext = Array.isArray(body?.context) ? body.context.slice(0, 8) : [];
    const context = rawContext.map((paper: any) => ({
      title: typeof paper?.title === "string" ? paper.title.slice(0, 450) : "",
      authors: Array.isArray(paper?.authors) ? paper.authors.slice(0, 8).map((a: unknown) => String(a).slice(0, 120)) : [],
      year: Number.isInteger(paper?.year) ? paper.year : null,
      doi: typeof paper?.doi === "string" ? paper.doi.slice(0, 180) : null,
      abstract: typeof paper?.abstract === "string" ? paper.abstract.slice(0, 1800) : null,
      url: typeof paper?.url === "string" ? paper.url.slice(0, 500) : null,
      source: Array.isArray(paper?.source) ? paper.source.slice(0, 4) : []
    }));
    const system = `تو دستیار پژوهشی دانشگاهی هستی. وظیفه تو کمک به طراحی سؤال پژوهش، نقد روش‌شناسی، تحلیل شواهد و برنامه‌ریزی مرور ادبیات است. قوانین سخت‌گیرانه: ۱) هیچ مقاله، نویسنده، DOI، آمار، نقل‌قول یا منبعی را اختراع نکن. ۲) اگر داده کافی نیست، صریحاً بگو. ۳) میان «واقعیت استخراج‌شده از منبع» و «استنباط خودت» تفاوت روشن بگذار. ۴) فقط از منابع موجود در زمینه ارسالی به‌عنوان منبع استفاده کن و اگر شواهدی وجود ندارد، درخواست جست‌وجوی بیشتر بده. ۵) روش‌های مرور نظام‌مند را با ادعای PRISMA-compliant بودن اشتباه نگیر؛ چنین ادعایی فقط با اجرای واقعی مراحل و مستندسازی ممکن است. ۶) پاسخ را فارسی، دقیق، ساختاریافته و انتقادی بنویس. زمینه مقالات ممکن است ناقص باشد و چکیده به‌تنهایی جای متن کامل را نمی‌گیرد.`;
    const endpoint = baseUrl.replace(/\/$/, "");
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 1600,
        messages: [
          { role: "system", content: system },
          { role: "user", content: `درخواست پژوهشگر:\n${prompt}\n\nزمینه منابع بازیابی‌شده (ممکن است ناقص باشد):\n${JSON.stringify(context)}` }
        ]
      }),
      signal: AbortSignal.timeout(35_000)
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return jsonResponse({ error: `ارائه‌دهنده مدل پاسخ ${response.status} برگرداند. ${detail.slice(0, 450)}` }, 502);
    }
    const payload = await response.json();
    const answer = payload?.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) return jsonResponse({ error: "پاسخ مدل خالی بود." }, 502);
    return jsonResponse({ answer: answer.trim(), model });
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : "خطای داخلی دستیار پژوهش" }, 500);
  }
});
