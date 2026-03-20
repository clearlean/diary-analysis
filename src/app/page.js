"use client";

import { useState, useEffect, useRef } from "react";
import {
  getDiaries,
  saveDiary,
  deleteDiary,
  getPropositions,
  saveProposition,
  reinforceProposition,
  deleteProposition,
  exportData,
  importData,
} from "@/lib/db";
import { useAuth } from "@/lib/supabase/auth-context";
import { generateId, formatDate, truncate } from "@/lib/utils";

// ============================================================
// TAB: 작성 (Write)
// ============================================================
function WriteTab({ onDiarySaved }) {
  const { supabase } = useAuth();
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [refinedAnalysis, setRefinedAnalysis] = useState(null);
  const [clarifyingAnswers, setClarifyingAnswers] = useState({});
  const [refining, setRefining] = useState(false);
  const [functionCallInfo, setFunctionCallInfo] = useState(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const textareaRef = useRef(null);

  const handleAnalyze = async () => {
    if (!content.trim()) return;
    setLoading(true);
    setError("");
    setAnalysis(null);
    setRefinedAnalysis(null);
    setClarifyingAnswers({});
    setFunctionCallInfo(null);

    try {
      setLoadingStage("일기를 읽고 있어요...");
      await new Promise((r) => setTimeout(r, 500));

      setLoadingStage("자기명제를 추출하고 있어요...");

      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ diaryContent: content }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      if (data.functionCallUsed) {
        setLoadingStage("기존 명제와 비교하고 있어요...");
        await new Promise((r) => setTimeout(r, 400));
      }

      setAnalysis(data.analysis);
      setFunctionCallInfo({
        used: data.functionCallUsed,
        keywords: data.searchKeywords,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setLoadingStage("");
    }
  };

  const handleRefine = async () => {
    const currentAnalysis = refinedAnalysis || analysis;
    const answers = currentAnalysis.clarifyingQuestions.map(
      (_, i) => clarifyingAnswers[i] || ""
    );
    if (answers.every((a) => !a.trim())) return;

    setRefining(true);
    setError("");

    try {
      const res = await fetch("/api/refine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          diaryContent: content,
          previousAnalysis: currentAnalysis,
          clarifyingAnswers: answers,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setRefinedAnalysis(data.analysis);
      setClarifyingAnswers({});
    } catch (err) {
      setError(err.message);
    } finally {
      setRefining(false);
    }
  };

  const handleApproveProposition = async (prop) => {
    const diaryId = generateId();
    const currentAnalysis = refinedAnalysis || analysis;

    // Save diary first (FK constraint: proposition_diary_links references diaries)
    const diary = {
      id: diaryId,
      content,
      analysis: currentAnalysis,
      refinedAnalysis,
      approvedPropositionIds: [],
      createdAt: new Date().toISOString(),
    };
    await saveDiary(supabase, diary);

    if (prop.type === "reinforce" && prop.relatedPropositionId) {
      await reinforceProposition(supabase, prop.relatedPropositionId, diaryId);
    } else {
      const newProp = {
        id: generateId(),
        text: prop.text,
        confirmedCount: 1,
        relatedDiaryIds: [diaryId],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await saveProposition(supabase, newProp);
      await supabase
        .from("proposition_diary_links")
        .upsert({
          proposition_id: newProp.id,
          diary_id: diaryId,
          user_id: (await supabase.auth.getUser()).data.user.id,
        });
    }

    onDiarySaved();
  };

  const handleSaveAll = async () => {
    const diaryId = generateId();
    const currentAnalysis = refinedAnalysis || analysis;

    // Save diary first (FK constraint)
    const diary = {
      id: diaryId,
      content,
      analysis: currentAnalysis,
      refinedAnalysis,
      approvedPropositionIds: [],
      createdAt: new Date().toISOString(),
    };
    await saveDiary(supabase, diary);

    const userId = (await supabase.auth.getUser()).data.user.id;

    // Then save all propositions + links
    for (const prop of currentAnalysis.propositions) {
      if (prop.type === "reinforce" && prop.relatedPropositionId) {
        await reinforceProposition(supabase, prop.relatedPropositionId, diaryId);
      } else {
        const newProp = {
          id: generateId(),
          text: prop.text,
          confirmedCount: 1,
          relatedDiaryIds: [diaryId],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        await saveProposition(supabase, newProp);
        await supabase
          .from("proposition_diary_links")
          .upsert({
            proposition_id: newProp.id,
            diary_id: diaryId,
            user_id: userId,
          });
      }
    }

    onDiarySaved();
    setSaved(true);

    setTimeout(() => {
      setContent("");
      setAnalysis(null);
      setRefinedAnalysis(null);
      setClarifyingAnswers({});
      setFunctionCallInfo(null);
      setSaved(false);
    }, 1500);
  };

  const handleReset = () => {
    setContent("");
    setAnalysis(null);
    setRefinedAnalysis(null);
    setClarifyingAnswers({});
    setError("");
    setFunctionCallInfo(null);
    setSaved(false);
  };

  const currentAnalysis = refinedAnalysis || analysis;

  return (
    <div className="max-w-2xl mx-auto">
      {/* Diary Input */}
      <div className="mb-6">
        <textarea
          ref={textareaRef}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="오늘 있었던 일, 느꼈던 감정을 자유롭게 쓰세요..."
          className="w-full min-h-[200px] p-5 bg-white border border-border rounded-xl text-ink text-[15px] leading-7 resize-y placeholder:text-muted/50 focus:border-accent/30 transition-colors"
          disabled={loading}
        />
        <div className="flex items-center justify-between mt-3">
          <span className="text-xs text-muted">
            {content.length > 0 && `${content.length}자`}
          </span>
          <div className="flex gap-2">
            {(analysis || content) && (
              <button
                onClick={handleReset}
                className="px-4 py-2 text-sm text-muted hover:text-ink transition-colors"
              >
                초기화
              </button>
            )}
            <button
              onClick={handleAnalyze}
              disabled={!content.trim() || loading}
              className="px-5 py-2.5 bg-accent text-white text-sm font-medium rounded-lg hover:bg-accent/90 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            >
              {loading ? "분석 중..." : "분석하기"}
            </button>
          </div>
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center gap-3 p-4 bg-accent-light/50 rounded-xl animate-fade-in">
          <div className="w-5 h-5 border-2 border-accent/30 border-t-accent rounded-full animate-spin-slow" />
          <span className="text-sm text-accent font-medium">{loadingStage}</span>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600 animate-fade-in">
          {error}
        </div>
      )}

      {/* Analysis Result */}
      {currentAnalysis && !loading && (
        <div className="space-y-4 animate-fade-in">
          {/* Function Call Info */}
          {functionCallInfo?.used && (
            <div className="flex items-center gap-2 px-3 py-2 bg-accent-light/40 rounded-lg text-xs text-accent">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
              기존 명제 검색됨: {functionCallInfo.keywords.map((k) => `"${k}"`).join(", ")}
            </div>
          )}

          {/* Experiences */}
          <div className="p-4 bg-white border border-border rounded-xl">
            <h3 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3">
              경험 & 감정
            </h3>
            {currentAnalysis.experiences?.map((exp, i) => (
              <div key={i} className="mb-2 last:mb-0">
                <p className="text-sm text-ink">{exp.description}</p>
                <span className="text-xs text-accent/70 mt-0.5 inline-block">
                  {exp.emotion}
                </span>
              </div>
            ))}
          </div>

          {/* Propositions */}
          <div className="p-4 bg-white border border-border rounded-xl">
            <h3 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3">
              추출된 자기명제
            </h3>
            <div className="space-y-3">
              {currentAnalysis.propositions?.map((prop, i) => (
                <div
                  key={i}
                  className="p-3 rounded-lg border border-border/60 hover:border-accent/30 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                            prop.type === "new"
                              ? "bg-green-100 text-green-700"
                              : prop.type === "reinforce"
                              ? "bg-blue-100 text-blue-700"
                              : "bg-orange-100 text-orange-700"
                          }`}
                        >
                          {prop.type === "new"
                            ? "신규"
                            : prop.type === "reinforce"
                            ? "강화"
                            : "충돌"}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-ink">
                        {prop.text}
                      </p>
                      <p className="text-xs text-muted mt-1">
                        {prop.reasoning}
                      </p>
                    </div>
                    <button
                      onClick={() => handleApproveProposition(prop)}
                      className="shrink-0 px-3 py-1.5 text-xs font-medium text-accent border border-accent/30 rounded-md hover:bg-accent hover:text-white transition-all"
                    >
                      승인
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Clarifying Questions */}
          {currentAnalysis.clarifyingQuestions?.length > 0 && (
            <div className="p-4 bg-warm border border-border rounded-xl">
              <h3 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3">
                엄밀화 질문
              </h3>
              <p className="text-xs text-muted mb-3">
                답변하면 명제가 더 정확해집니다.
              </p>
              <div className="space-y-3">
                {currentAnalysis.clarifyingQuestions.map((q, i) => (
                  <div key={i}>
                    <p className="text-sm text-ink mb-1.5">{q}</p>
                    <textarea
                      value={clarifyingAnswers[i] || ""}
                      onChange={(e) =>
                        setClarifyingAnswers((prev) => ({
                          ...prev,
                          [i]: e.target.value,
                        }))
                      }
                      placeholder="답변을 입력하세요..."
                      className="w-full p-2.5 bg-white border border-border rounded-lg text-sm resize-none h-16 placeholder:text-muted/40"
                    />
                  </div>
                ))}
              </div>
              <button
                onClick={handleRefine}
                disabled={
                  refining ||
                  Object.values(clarifyingAnswers).every((v) => !v?.trim())
                }
                className="mt-3 px-4 py-2 bg-accent text-white text-sm rounded-lg hover:bg-accent/90 disabled:opacity-40 transition-all"
              >
                {refining ? "정제 중..." : "명제 정제하기"}
              </button>
            </div>
          )}

          {/* Overall Insight */}
          <div className="p-4 bg-accent-light/30 border border-accent/10 rounded-xl">
            <h3 className="text-xs font-semibold text-accent uppercase tracking-wider mb-2">
              통찰
            </h3>
            <p className="text-sm text-ink leading-relaxed">
              {currentAnalysis.overallInsight}
            </p>
          </div>

          {/* Save All Button */}
          <div className="flex justify-end pt-2">
            <button
              onClick={handleSaveAll}
              className={`px-6 py-2.5 text-sm font-medium rounded-lg transition-all ${
                saved
                  ? "bg-green-500 text-white"
                  : "bg-ink text-white hover:bg-ink/80"
              }`}
            >
              {saved ? "저장됨 ✓" : "전체 승인 & 저장"}
            </button>
          </div>

          {refinedAnalysis && (
            <p className="text-xs text-center text-accent">
              ✦ 명제가 정제되었습니다
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================
// TAB: 명제 (Propositions)
// ============================================================
function PropositionsTab({ refreshKey }) {
  const { supabase } = useAuth();
  const [propositions, setPropositions] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState("");

  useEffect(() => {
    getPropositions(supabase).then(setPropositions).catch(console.error);
  }, [refreshKey, supabase]);

  const handleDelete = async (id) => {
    await deleteProposition(supabase, id);
    getPropositions(supabase).then(setPropositions).catch(console.error);
  };

  const handleEdit = (prop) => {
    setEditingId(prop.id);
    setEditText(prop.text);
  };

  const handleSaveEdit = async (prop) => {
    const updated = { ...prop, text: editText, updatedAt: new Date().toISOString() };
    await saveProposition(supabase, updated);
    getPropositions(supabase).then(setPropositions).catch(console.error);
    setEditingId(null);
  };

  const getStrengthStyle = (count) => {
    if (count >= 5) return "border-l-4 border-l-accent bg-accent-light/20";
    if (count >= 3) return "border-l-4 border-l-accent/60";
    if (count >= 2) return "border-l-4 border-l-accent/30";
    return "border-l-4 border-l-border";
  };

  if (propositions.length === 0) {
    return (
      <div className="max-w-2xl mx-auto text-center py-20">
        <div className="text-4xl mb-4">◇</div>
        <p className="text-muted text-sm">
          아직 자기명제가 없어요.
          <br />
          일기를 쓰고 분석하면 명제가 쌓입니다.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <p className="text-xs text-muted">{propositions.length}개의 명제</p>
      </div>
      <div className="space-y-2">
        {propositions.map((prop) => (
          <div
            key={prop.id}
            className={`p-4 bg-white rounded-xl transition-all ${getStrengthStyle(
              prop.confirmedCount
            )}`}
          >
            {editingId === prop.id ? (
              <div className="flex gap-2">
                <input
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  className="flex-1 px-3 py-1.5 border border-border rounded-lg text-sm"
                  autoFocus
                />
                <button
                  onClick={() => handleSaveEdit(prop)}
                  className="px-3 py-1.5 bg-accent text-white text-xs rounded-lg"
                >
                  저장
                </button>
                <button
                  onClick={() => setEditingId(null)}
                  className="px-3 py-1.5 text-xs text-muted"
                >
                  취소
                </button>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <p className="text-sm font-medium text-ink">{prop.text}</p>
                  <div className="flex items-center gap-3 mt-2 text-xs text-muted">
                    <span>확인 {prop.confirmedCount}회</span>
                    <span>·</span>
                    <span>
                      관련 일기 {prop.relatedDiaryIds?.length || 0}개
                    </span>
                    <span>·</span>
                    <span>{formatDate(prop.createdAt)}</span>
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button
                    onClick={() => handleEdit(prop)}
                    className="p-1.5 text-muted hover:text-ink transition-colors"
                    title="수정"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                  </button>
                  <button
                    onClick={() => handleDelete(prop.id)}
                    className="p-1.5 text-muted hover:text-red-500 transition-colors"
                    title="삭제"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// TAB: 기록 (History)
// ============================================================
function HistoryTab({ refreshKey }) {
  const { supabase } = useAuth();
  const [diaries, setDiaries] = useState([]);
  const [expandedId, setExpandedId] = useState(null);

  useEffect(() => {
    getDiaries(supabase).then(setDiaries).catch(console.error);
  }, [refreshKey, supabase]);

  const handleDelete = async (id) => {
    await deleteDiary(supabase, id);
    getDiaries(supabase).then(setDiaries).catch(console.error);
  };

  if (diaries.length === 0) {
    return (
      <div className="max-w-2xl mx-auto text-center py-20">
        <div className="text-4xl mb-4">◇</div>
        <p className="text-muted text-sm">
          아직 기록이 없어요.
          <br />
          첫 일기를 써보세요.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <p className="text-xs text-muted mb-4">{diaries.length}개의 기록</p>
      <div className="space-y-3">
        {diaries.map((diary) => {
          const isExpanded = expandedId === diary.id;
          const displayAnalysis = diary.refinedAnalysis || diary.analysis;
          return (
            <div
              key={diary.id}
              className="bg-white border border-border rounded-xl overflow-hidden transition-all"
            >
              <div
                className="p-4 cursor-pointer hover:bg-warm/30 transition-colors"
                onClick={() =>
                  setExpandedId(isExpanded ? null : diary.id)
                }
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <p className="text-xs text-muted mb-1">
                      {formatDate(diary.createdAt)}
                    </p>
                    <p className="text-sm text-ink">
                      {truncate(diary.content, 120)}
                    </p>
                    {displayAnalysis?.propositions && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {displayAnalysis.propositions.slice(0, 3).map((p, i) => (
                          <span
                            key={i}
                            className={`text-[10px] px-2 py-0.5 rounded-full ${
                              p.type === "new"
                                ? "bg-green-50 text-green-600"
                                : p.type === "reinforce"
                                ? "bg-blue-50 text-blue-600"
                                : "bg-orange-50 text-orange-600"
                            }`}
                          >
                            {truncate(p.text, 25)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className={`shrink-0 text-muted transition-transform ${
                      isExpanded ? "rotate-180" : ""
                    }`}
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </div>
              </div>

              {isExpanded && displayAnalysis && (
                <div className="px-4 pb-4 border-t border-border/50 pt-3 animate-fade-in">
                  {/* Full content */}
                  <div className="mb-3 p-3 bg-paper rounded-lg">
                    <p className="text-xs text-muted mb-1 font-medium">
                      전체 내용
                    </p>
                    <p className="text-sm text-ink whitespace-pre-wrap leading-relaxed">
                      {diary.content}
                    </p>
                  </div>

                  {/* Experiences */}
                  {displayAnalysis.experiences?.map((exp, i) => (
                    <div key={i} className="mb-2">
                      <p className="text-xs text-ink">{exp.description}</p>
                      <span className="text-[10px] text-accent">
                        {exp.emotion}
                      </span>
                    </div>
                  ))}

                  {/* Propositions */}
                  <div className="mt-3 space-y-1.5">
                    {displayAnalysis.propositions?.map((p, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-2 text-xs"
                      >
                        <span
                          className={`shrink-0 w-1.5 h-1.5 rounded-full ${
                            p.type === "new"
                              ? "bg-green-500"
                              : p.type === "reinforce"
                              ? "bg-blue-500"
                              : "bg-orange-500"
                          }`}
                        />
                        <span className="text-ink">{p.text}</span>
                      </div>
                    ))}
                  </div>

                  {/* Insight */}
                  {displayAnalysis.overallInsight && (
                    <div className="mt-3 p-2.5 bg-accent-light/20 rounded-lg">
                      <p className="text-xs text-ink leading-relaxed">
                        {displayAnalysis.overallInsight}
                      </p>
                    </div>
                  )}

                  <div className="mt-3 flex justify-end">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(diary.id);
                      }}
                      className="text-xs text-muted hover:text-red-500 transition-colors"
                    >
                      삭제
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================
// SETTINGS: Export/Import
// ============================================================
function SettingsPanel({ onImported }) {
  const { supabase } = useAuth();
  const [importStatus, setImportStatus] = useState("");

  const handleExport = async () => {
    const data = await exportData(supabase);
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `자기명제일기_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const result = await importData(supabase, ev.target.result);
        setImportStatus(
          `가져오기 완료: 일기 ${result.diaries}개, 명제 ${result.propositions}개`
        );
        onImported();
      } catch {
        setImportStatus("가져오기 실패: 파일 형식을 확인해주세요.");
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="max-w-2xl mx-auto py-8">
      <h2 className="text-sm font-semibold text-ink mb-4">데이터 관리</h2>
      <div className="flex gap-3">
        <button
          onClick={handleExport}
          className="px-4 py-2 text-sm border border-border rounded-lg hover:bg-warm transition-colors"
        >
          데이터 내보내기 (JSON)
        </button>
        <label className="px-4 py-2 text-sm border border-border rounded-lg hover:bg-warm transition-colors cursor-pointer">
          데이터 가져오기
          <input
            type="file"
            accept=".json"
            onChange={handleImport}
            className="hidden"
          />
        </label>
      </div>
      {importStatus && (
        <p className="text-xs text-muted mt-2">{importStatus}</p>
      )}
    </div>
  );
}

// ============================================================
// MAIN PAGE
// ============================================================
export default function Home() {
  const { user, supabase } = useAuth();
  const [activeTab, setActiveTab] = useState("write");
  const [refreshKey, setRefreshKey] = useState(0);
  const [showSettings, setShowSettings] = useState(false);

  const tabs = [
    { id: "write", label: "작성" },
    { id: "propositions", label: "명제" },
    { id: "history", label: "기록" },
  ];

  const handleRefresh = () => setRefreshKey((k) => k + 1);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = "/login";
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-paper/80 backdrop-blur-md border-b border-border/50">
        <div className="max-w-3xl mx-auto px-4">
          <div className="flex items-center justify-between h-14">
            <h1 className="text-base font-semibold text-ink tracking-tight">
              자기명제 일기
            </h1>
            <div className="flex items-center gap-3">
              {user?.email && (
                <span className="text-xs text-muted hidden sm:block">
                  {user.email}
                </span>
              )}
              <button
                onClick={handleLogout}
                className="text-xs text-muted hover:text-ink transition-colors"
              >
                로그아웃
              </button>
              <button
                onClick={() => setShowSettings(!showSettings)}
                className="p-2 text-muted hover:text-ink transition-colors"
                title="설정"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                </svg>
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  setShowSettings(false);
                }}
                className={`px-4 py-2.5 text-sm font-medium transition-all border-b-2 ${
                  activeTab === tab.id && !showSettings
                    ? "text-accent border-accent"
                    : "text-muted border-transparent hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-3xl mx-auto px-4 py-6">
        {showSettings ? (
          <SettingsPanel onImported={handleRefresh} />
        ) : activeTab === "write" ? (
          <WriteTab onDiarySaved={handleRefresh} />
        ) : activeTab === "propositions" ? (
          <PropositionsTab refreshKey={refreshKey} />
        ) : (
          <HistoryTab refreshKey={refreshKey} />
        )}
      </main>
    </div>
  );
}
