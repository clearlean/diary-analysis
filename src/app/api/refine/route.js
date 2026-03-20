import { NextResponse } from "next/server";
import { REFINE_PROMPT } from "@/lib/prompts";
import { createClient } from "@/lib/supabase/server";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = "openai/gpt-4o-mini";

export async function POST(request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "인증이 필요합니다." }, { status: 401 });
    }

    const { diaryContent, previousAnalysis, clarifyingAnswers } =
      await request.json();

    if (!process.env.OPENROUTER_API_KEY) {
      return NextResponse.json(
        { error: "API 키가 설정되지 않았습니다." },
        { status: 500 }
      );
    }

    // Build context for refinement
    const qaText = previousAnalysis.clarifyingQuestions
      .map((q, i) => `질문: ${q}\n답변: ${clarifyingAnswers[i] || "(답변 없음)"}`)
      .join("\n\n");

    const messages = [
      { role: "system", content: REFINE_PROMPT },
      {
        role: "user",
        content: `## 원본 일기\n${diaryContent}\n\n## 이전 분석 결과\n${JSON.stringify(previousAnalysis, null, 2)}\n\n## 엄밀화 질문에 대한 사용자 답변\n${qaText}\n\n위 답변을 반영하여 명제를 정제해주세요.`,
      },
    ];

    const res = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages,
        temperature: 0.7,
        max_tokens: 2000,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`OpenRouter error: ${res.status} ${err}`);
    }

    const data = await res.json();
    let content = data.choices[0].message.content;
    content = content.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();

    let analysis;
    try {
      analysis = JSON.parse(content);
    } catch {
      const match = content.match(/\{[\s\S]*\}/);
      if (match) analysis = JSON.parse(match[0]);
      else throw new Error("Failed to parse refined analysis");
    }

    return NextResponse.json({ analysis });
  } catch (error) {
    console.error("Refine error:", error);
    return NextResponse.json(
      { error: error.message || "정제 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
