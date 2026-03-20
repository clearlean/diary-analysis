// db.js — Supabase 기반 데이터 접근 레이어
// 모든 함수는 supabase 클라이언트를 첫 번째 인자로 받습니다.

function diaryFromRow(row) {
  return {
    id: row.id,
    content: row.content,
    analysis: row.analysis,
    refinedAnalysis: row.refined_analysis,
    approvedPropositionIds: row.approved_proposition_ids ?? [],
    createdAt: row.created_at,
  };
}

function propositionFromRow(row) {
  return {
    id: row.id,
    text: row.text,
    confirmedCount: row.confirmed_count,
    relatedDiaryIds: (row.proposition_diary_links ?? []).map((l) => l.diary_id),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// --- Diary ---

export async function getDiaries(supabase) {
  const { data, error } = await supabase
    .from("diaries")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map(diaryFromRow);
}

export async function saveDiary(supabase, entry) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { error } = await supabase.from("diaries").upsert({
    id: entry.id,
    user_id: user.id,
    content: entry.content,
    analysis: entry.analysis ?? null,
    refined_analysis: entry.refinedAnalysis ?? null,
    approved_proposition_ids: entry.approvedPropositionIds ?? [],
    created_at: entry.createdAt,
  });
  if (error) throw error;
}

export async function deleteDiary(supabase, id) {
  const { error } = await supabase.from("diaries").delete().eq("id", id);
  if (error) throw error;
}

// --- Propositions ---

export async function getPropositions(supabase) {
  const { data, error } = await supabase
    .from("propositions")
    .select("*, proposition_diary_links(diary_id)")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map(propositionFromRow);
}

export async function saveProposition(supabase, prop) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { error } = await supabase.from("propositions").upsert({
    id: prop.id,
    user_id: user.id,
    text: prop.text,
    confirmed_count: prop.confirmedCount ?? 1,
    created_at: prop.createdAt,
    updated_at: prop.updatedAt,
  });
  if (error) throw error;
}

export async function reinforceProposition(supabase, id, diaryId) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: prop, error: fetchError } = await supabase
    .from("propositions")
    .select("confirmed_count")
    .eq("id", id)
    .single();
  if (fetchError) throw fetchError;

  const { error: updateError } = await supabase
    .from("propositions")
    .update({
      confirmed_count: prop.confirmed_count + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (updateError) throw updateError;

  const { error: linkError } = await supabase
    .from("proposition_diary_links")
    .upsert({ proposition_id: id, diary_id: diaryId, user_id: user.id });
  if (linkError) throw linkError;
}

export async function deleteProposition(supabase, id) {
  const { error } = await supabase
    .from("propositions")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

export async function searchPropositions(supabase, keyword) {
  if (!keyword) return getPropositions(supabase);
  const { data, error } = await supabase
    .from("propositions")
    .select("*, proposition_diary_links(diary_id)")
    .ilike("text", `%${keyword}%`)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map(propositionFromRow);
}

// --- Export / Import ---

export async function exportData(supabase) {
  const [diaries, propositions] = await Promise.all([
    getDiaries(supabase),
    getPropositions(supabase),
  ]);
  return JSON.stringify(
    { diaries, propositions, exportedAt: new Date().toISOString() },
    null,
    2
  );
}

export async function importData(supabase, jsonStr) {
  const data = JSON.parse(jsonStr);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (data.diaries) {
    for (const diary of data.diaries) {
      await saveDiary(supabase, diary);
    }
  }
  if (data.propositions) {
    for (const prop of data.propositions) {
      await saveProposition(supabase, prop);
      if (prop.relatedDiaryIds?.length) {
        for (const diaryId of prop.relatedDiaryIds) {
          await supabase
            .from("proposition_diary_links")
            .upsert({ proposition_id: prop.id, diary_id: diaryId, user_id: user.id })
            .throwOnError();
        }
      }
    }
  }
  return {
    diaries: data.diaries?.length ?? 0,
    propositions: data.propositions?.length ?? 0,
  };
}
