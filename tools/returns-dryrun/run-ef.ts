// تشغيل الدالة محلياً على بورت (Deno.serve من غير options بياخد 8000)
const s = Deno.serve; // deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: any) => s({ port: Number(Deno.env.get("PORT") ?? 5598), hostname: "127.0.0.1" }, h);
await import("../../supabase/functions/return-form/index.ts");
