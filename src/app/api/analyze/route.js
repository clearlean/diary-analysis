import { NextResponse } from "next/server";
import { SYSTEM_PROMPT, FUNCTION_DEFINITIONS } from "@/lib/prompts";
import { createClient } from "@/lib/supabase/server";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = "openai/gpt-4o-mini";

async function callLLM(messages, tools = null) {
  const body = {
    model: MODEL,
    messages,
    temperature: 0.7,
    max_tokens: 2000,
  };
  if (tools) {
    body.tools = tools;
    body.tool_choice = "auto";
  }

  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenRouter error: ${res.status} ${err}`);
  }

  return res.json();
}

function parseAnalysis(content) {
  try {
    let text = content;
    text = text.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
    return JSON.parse(text);
  } catch (e) {
    const match = content.match(/\{[\s\S]*\}/);
    if (match) {
      return JSON.parse(match[0]);
    }
    throw new Error("Failed to parse LLM response as JSON");
  }
}

export async function POST(request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "인증이 필요합니다." }, { status: 401 });
    }

    const { diaryContent } = await request.json();

    if (!diaryContent || !diaryContent.trim()) {
      return NextResponse.json(
        { error: "일기 내용을 입력해주세요." },
        { status: 400 }
      );
    }

    if (!process.env.OPENROUTER_API_KEY) {
      return NextResponse.json(
        { error: "API 키가 설정되지 않았습니다." },
        { status: 500 }
      );
    }

    // Step 1: Send diary + function definitions to LLM
    const messages = [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `다음 일기를 분석하여 자기명제를 추출해주세요.\n\n---\n${diaryContent}\n---`,
      },
    ];

    const firstResponse = await callLLM(messages, FUNCTION_DEFINITIONS);
    const firstChoice = firstResponse.choices[0];

    // Step 2: Check if LLM wants to call a function
    if (firstChoice.finish_reason === "tool_calls" || firstChoice.message.tool_calls) {
      const toolCalls = firstChoice.message.tool_calls;

      messages.push(firstChoice.message);

      // Process each tool call — fetch propositions from DB server-side
      for (const toolCall of toolCalls) {
        if (toolCall.function.name === "search_propositions") {
          const args = JSON.parse(toolCall.function.arguments);
          const keyword = args.keyword || "";

          const { data: results } = await supabase
            .from("propositions")
            .select("id, text, confirmed_count")
            .ilike("text", `%${keyword}%`);

          const { count: totalExisting } = await supabase
            .from("propositions")
            .select("*", { count: "exact", head: true });

          messages.push({
            role: "tool",
            tool_call_id: toolCall.id,
            content: JSON.stringify({
              keyword,
              results: (results ?? []).map((p) => ({
                id: p.id,
                text: p.text,
                confirmedCount: p.confirmed_count,
              })),
              totalExisting: totalExisting ?? 0,
            }),
          });
        }
      }

      // Step 3: Get final analysis with function results
      const secondResponse = await callLLM(messages, FUNCTION_DEFINITIONS);
      const content = secondResponse.choices[0].message.content;
      const analysis = parseAnalysis(content);

      return NextResponse.json({
        analysis,
        functionCallUsed: true,
        searchKeywords: toolCalls
          .filter((tc) => tc.function.name === "search_propositions")
          .map((tc) => JSON.parse(tc.function.arguments).keyword),
      });
    }

    // No function call — direct response
    const content = firstChoice.message.content;
    const analysis = parseAnalysis(content);

    return NextResponse.json({
      analysis,
      functionCallUsed: false,
      searchKeywords: [],
    });
  } catch (error) {
    console.error("Analyze error:", error);
    return NextResponse.json(
      { error: error.message || "분석 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
