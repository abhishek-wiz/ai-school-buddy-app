"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type DraftSummary = {
  draft_id: string;
  tenant_id: string;
  board: string;
  class_level: string;
  subject: string;
  topic: string;
  status: string;
};

type DraftQuestion = {
  id: string;
  draftId: string;
  tenantId: string;
  prompt: string;
  marks: number;
  difficulty: string;
  position: number;
};

type DraftDetailPayload = {
  draft: DraftSummary;
  questions: DraftQuestion[];
};

type BlueprintConfig = {
  sections: Array<{ name: string; marks: number }>;
  difficultyTarget: { easy: number; medium: number; hard: number };
  totalMarks: number;
};

type ChecklistResult = {
  status: "warning" | "blocked" | "compliant";
  issues: Array<{
    code: string;
    message: string;
    severity: "warning" | "blocked";
    target_type?: "section" | "question";
    target_id?: string;
  }>;
  summary: { issue_count: number; blocked_count: number; warning_count: number };
  runAt: string;
};

type TeacherDraftWorkbenchProps = {
  tenantId: string;
};

async function readJson(response: Response) {
  const payload = (await response.json()) as {
    data?: unknown;
    error?: { message?: string };
  };
  if (!response.ok) {
    throw new Error(payload.error?.message ?? "Request failed");
  }
  return payload.data;
}

export function TeacherDraftWorkbench({ tenantId }: TeacherDraftWorkbenchProps) {
  const [drafts, setDrafts] = useState<DraftSummary[]>([]);
  const [selectedDraftId, setSelectedDraftId] = useState<string | null>(null);
  const [selectedDraft, setSelectedDraft] = useState<DraftDetailPayload | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>("Ready");
  const [statusTone, setStatusTone] = useState<"neutral" | "loading" | "success" | "error">(
    "neutral",
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isRunningChecklist, setIsRunningChecklist] = useState(false);
  const [form, setForm] = useState({
    board: "CBSE",
    class_level: "8",
    subject: "Science",
    topic: "Light",
  });
  const [questionDrafts, setQuestionDrafts] = useState<Record<string, string>>({});
  const [blueprintSections, setBlueprintSections] = useState<Array<{ name: string; marks: number }>>([
    { name: "Section A", marks: 5 },
    { name: "Section B", marks: 5 },
  ]);
  const [difficultyTarget, setDifficultyTarget] = useState({ easy: 40, medium: 40, hard: 20 });
  const [checklist, setChecklist] = useState<ChecklistResult | null>(null);
  const [qualityAck, setQualityAck] = useState(false);
  const [approvalState, setApprovalState] = useState<{
    qualityPolicyAck: boolean;
    approvedByUserId?: string;
    approvedAt?: string;
  } | null>(null);
  const [focusedQuestionId, setFocusedQuestionId] = useState<string | null>(null);

  const selectedQuestions = useMemo(
    () => selectedDraft?.questions ?? [],
    [selectedDraft],
  );

  const selectedDraftSummary = useMemo(() => {
    if (!selectedDraft) {
      return null;
    }
    return `${selectedDraft.draft.subject} • ${selectedDraft.draft.topic} • ${selectedDraft.draft.status}`;
  }, [selectedDraft]);

  const totalBlueprintMarks = useMemo(
    () => blueprintSections.reduce((acc, section) => acc + section.marks, 0),
    [blueprintSections],
  );
  const totalQuestionMarks = useMemo(
    () => selectedQuestions.reduce((acc, question) => acc + question.marks, 0),
    [selectedQuestions],
  );

  function beginAction(message: string) {
    setStatusTone("loading");
    setStatusMessage(message);
  }

  function completeAction(message: string) {
    setStatusTone("success");
    setStatusMessage(message);
  }

  function failAction(defaultMessage: string, error: unknown) {
    setStatusTone("error");
    setStatusMessage(error instanceof Error ? error.message : defaultMessage);
  }

  const loadDrafts = useCallback(async () => {
    const response = await fetch(`/api/protected/tenant/${tenantId}/assessments/drafts`);
    const data = (await readJson(response)) as DraftSummary[];
    setDrafts(data);
    if (!selectedDraftId && data.length > 0) {
      setSelectedDraftId(data[0].draft_id);
    }
  }, [selectedDraftId, tenantId]);

  const loadDraftDetail = useCallback(async (draftId: string) => {
    setQualityAck(false);
    const response = await fetch(`/api/protected/tenant/${tenantId}/assessments/drafts/${draftId}`);
    const data = (await readJson(response)) as DraftDetailPayload;
    setSelectedDraft(data);
    const nextDrafts: Record<string, string> = {};
    for (const question of data.questions) {
      nextDrafts[question.id] = question.prompt;
    }
    setQuestionDrafts(nextDrafts);
    const [blueprintRes, checklistRes, approvalRes] = await Promise.all([
      fetch(`/api/protected/tenant/${tenantId}/assessments/drafts/${draftId}/blueprint`),
      fetch(`/api/protected/tenant/${tenantId}/assessments/drafts/${draftId}/checklist`),
      fetch(`/api/protected/tenant/${tenantId}/assessments/drafts/${draftId}/approval`),
    ]);
    const blueprintData = (await readJson(blueprintRes)) as { config: BlueprintConfig | null };
    if (blueprintData.config) {
      setBlueprintSections(blueprintData.config.sections);
      setDifficultyTarget(blueprintData.config.difficultyTarget);
    }
    const checklistData = (await readJson(checklistRes)) as { checklist: ChecklistResult | null };
    setChecklist(checklistData.checklist);
    const approvalData = (await readJson(approvalRes)) as {
      approval: {
        qualityPolicyAck: boolean;
        approvedByUserId?: string;
        approvedAt?: string;
      } | null;
    };
    setApprovalState(approvalData.approval);
    setQualityAck(Boolean(approvalData.approval?.qualityPolicyAck));
  }, [tenantId]);

  useEffect(() => {
    void (async () => {
      try {
        await loadDrafts();
      } catch (error) {
        failAction("Failed to load drafts", error);
      }
    })();
  }, [loadDrafts]);

  useEffect(() => {
    if (!selectedDraftId) {
      setSelectedDraft(null);
      return;
    }
    void (async () => {
      try {
        await loadDraftDetail(selectedDraftId);
      } catch (error) {
        failAction("Failed to load draft", error);
      }
    })();
  }, [selectedDraftId, loadDraftDetail]);

  async function createDraft() {
    setIsLoading(true);
    beginAction("Creating draft...");
    try {
      const response = await fetch(`/api/protected/tenant/${tenantId}/assessments/drafts`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await readJson(response)) as DraftSummary;
      await loadDrafts();
      setSelectedDraftId(data.draft_id);
      completeAction("Draft created.");
    } catch (error) {
      failAction("Create failed", error);
    } finally {
      setIsLoading(false);
    }
  }

  async function generateDraft() {
    if (!selectedDraftId) {
      return;
    }
    setIsLoading(true);
    beginAction("Generating questions...");
    try {
      const response = await fetch(
        `/api/protected/tenant/${tenantId}/assessments/drafts/${selectedDraftId}/generate`,
        { method: "POST" },
      );
      await readJson(response);
      await loadDraftDetail(selectedDraftId);
      await loadDrafts();
      completeAction("Generation completed.");
    } catch (error) {
      failAction("Generate failed", error);
    } finally {
      setIsLoading(false);
    }
  }

  async function saveDraft() {
    if (!selectedDraftId) {
      return;
    }
    setIsLoading(true);
    beginAction("Saving draft...");
    try {
      const response = await fetch(
        `/api/protected/tenant/${tenantId}/assessments/drafts/${selectedDraftId}/save`,
        { method: "POST" },
      );
      await readJson(response);
      await loadDrafts();
      await loadDraftDetail(selectedDraftId);
      completeAction("Draft saved.");
    } catch (error) {
      failAction("Save failed", error);
    } finally {
      setIsLoading(false);
    }
  }

  async function duplicateDraft() {
    if (!selectedDraftId) {
      return;
    }
    setIsLoading(true);
    beginAction("Duplicating draft...");
    try {
      const response = await fetch(
        `/api/protected/tenant/${tenantId}/assessments/drafts/${selectedDraftId}?action=duplicate`,
        { method: "POST" },
      );
      const data = (await readJson(response)) as { duplicated_draft_id: string };
      await loadDrafts();
      setSelectedDraftId(data.duplicated_draft_id);
      completeAction("Draft duplicated.");
    } catch (error) {
      failAction("Duplicate failed", error);
    } finally {
      setIsLoading(false);
    }
  }

  async function editQuestion(questionId: string) {
    if (!selectedDraftId) {
      return;
    }
    setIsLoading(true);
    beginAction("Saving question update...");
    try {
      const response = await fetch(
        `/api/protected/tenant/${tenantId}/assessments/drafts/${selectedDraftId}/questions/${questionId}`,
        {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ prompt: questionDrafts[questionId] ?? "" }),
        },
      );
      await readJson(response);
      await loadDraftDetail(selectedDraftId);
      completeAction("Question updated.");
    } catch (error) {
      failAction("Update failed", error);
    } finally {
      setIsLoading(false);
    }
  }

  async function regenerateQuestion(questionId: string) {
    if (!selectedDraftId) {
      return;
    }
    setIsLoading(true);
    beginAction("Regenerating question...");
    try {
      const response = await fetch(
        `/api/protected/tenant/${tenantId}/assessments/drafts/${selectedDraftId}/questions/${questionId}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({}),
        },
      );
      await readJson(response);
      await loadDraftDetail(selectedDraftId);
      completeAction("Question regenerated.");
    } catch (error) {
      failAction("Regenerate failed", error);
    } finally {
      setIsLoading(false);
    }
  }

  async function saveBlueprint() {
    if (!selectedDraftId) return;
    setIsLoading(true);
    beginAction("Saving blueprint settings...");
    try {
      const response = await fetch(
        `/api/protected/tenant/${tenantId}/assessments/drafts/${selectedDraftId}/blueprint`,
        {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            sections: blueprintSections,
            difficulty_target: difficultyTarget,
          }),
        },
      );
      await readJson(response);
      await loadDraftDetail(selectedDraftId);
      completeAction("Blueprint settings saved.");
    } catch (error) {
      failAction("Blueprint save failed", error);
    } finally {
      setIsLoading(false);
    }
  }

  async function runChecklist() {
    if (!selectedDraftId) return;
    setIsRunningChecklist(true);
    beginAction("Running compliance checklist...");
    try {
      const response = await fetch(
        `/api/protected/tenant/${tenantId}/assessments/drafts/${selectedDraftId}/checklist`,
        { method: "POST" },
      );
      const data = (await readJson(response)) as { checklist: ChecklistResult };
      setChecklist(data.checklist);
      completeAction(`Checklist status: ${data.checklist.status}`);
    } catch (error) {
      failAction("Checklist run failed", error);
    } finally {
      setIsRunningChecklist(false);
    }
  }

  async function submitApproval() {
    if (!selectedDraftId) return;
    setIsLoading(true);
    beginAction("Submitting approval...");
    try {
      const response = await fetch(
        `/api/protected/tenant/${tenantId}/assessments/drafts/${selectedDraftId}/approval`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ quality_policy_ack: qualityAck }),
        },
      );
      const data = (await readJson(response)) as {
        approval: { qualityPolicyAck: boolean; approvedByUserId?: string; approvedAt?: string };
      };
      setApprovalState(data.approval);
      completeAction("Approval recorded. Export gate conditions satisfied.");
    } catch (error) {
      failAction("Approval failed", error);
    } finally {
      setIsLoading(false);
    }
  }

  function jumpToFix(targetQuestionId?: string, targetType?: "section" | "question") {
    if (targetType === "section") {
      const sectionElement = document.getElementById("blueprint-editor");
      if (sectionElement) {
        sectionElement.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      completeAction("Jumped to blueprint section configuration.");
      return;
    }
    if (!targetQuestionId) return;
    setFocusedQuestionId(targetQuestionId);
    const element = document.getElementById(`question-editor-${targetQuestionId}`);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    completeAction("Jumped to the flagged question.");
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Teacher Draft Workbench</h1>
      <p className="mt-2 text-sm text-zinc-600">
        Tenant: <span className="font-medium">{tenantId}</span>
      </p>
      <div
        className={`mt-4 rounded-md border px-3 py-2 text-sm ${
          statusTone === "error"
            ? "border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
            : statusTone === "success"
              ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
              : statusTone === "loading"
                ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200"
                : "border-zinc-300 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
        }`}
      >
        {isLoading ? "Working..." : statusMessage}
      </div>

      <section className="mt-6 rounded-xl border border-zinc-200 bg-white/60 p-5 dark:bg-zinc-950/40">
        <h2 className="text-lg font-medium">Start New Draft</h2>
        <p className="mt-1 text-sm text-zinc-600">Choose context first, then create a tenant-scoped draft.</p>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          {([
            ["board", "Board"],
            ["class_level", "Class / Grade"],
            ["subject", "Subject"],
            ["topic", "Topic / Chapter"],
          ] as const).map(([field, label]) => (
            <label key={field} className="grid gap-1 text-sm">
              {label}
              <input
                className="rounded-md border border-zinc-300 px-3 py-2 shadow-sm"
                value={form[field]}
                onChange={(event) => setForm((prev) => ({ ...prev, [field]: event.target.value }))}
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          disabled={isLoading}
          onClick={createDraft}
          className="mt-4 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white shadow-sm disabled:opacity-60"
        >
          Create Draft
        </button>
      </section>

      <section
        id="blueprint-editor"
        className="mt-6 rounded-xl border border-zinc-200 bg-white/60 p-5 dark:bg-zinc-950/40"
      >
        <h2 className="text-lg font-medium">Saved Drafts</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {drafts.length === 0 ? (
            <p className="text-sm text-zinc-600">No drafts yet. Create your first draft above.</p>
          ) : null}
          {drafts.map((draft) => (
            <button
              key={draft.draft_id}
              type="button"
              onClick={() => setSelectedDraftId(draft.draft_id)}
              className={`rounded-md border px-3 py-2 text-left text-sm transition-colors ${
                selectedDraftId === draft.draft_id
                  ? "border-zinc-900 bg-zinc-100 dark:bg-zinc-900"
                  : "border-zinc-300 hover:border-zinc-400"
              }`}
            >
              {draft.subject} - {draft.topic} ({draft.status})
            </button>
          ))}
        </div>
      </section>

      <section className="mt-6 rounded-xl border border-zinc-200 bg-white/60 p-5 dark:bg-zinc-950/40">
        <h2 className="text-lg font-medium">Draft Actions</h2>
        <p className="mt-1 text-sm text-zinc-600">
          {selectedDraftSummary
            ? `Selected: ${selectedDraftSummary}`
            : "Select a draft from saved drafts to continue."}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isLoading || !selectedDraftId}
            onClick={generateDraft}
            className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white shadow-sm disabled:opacity-60"
          >
            Generate Questions
          </button>
          <button
            type="button"
            disabled={isLoading || !selectedDraftId}
            onClick={saveDraft}
            className="rounded-md border border-zinc-400 bg-zinc-50 px-3 py-2 text-sm font-medium shadow-sm disabled:opacity-60 dark:bg-zinc-900"
          >
            Save
          </button>
          <button
            type="button"
            disabled={isLoading || !selectedDraftId}
            onClick={duplicateDraft}
            className="rounded-md border border-zinc-400 bg-zinc-50 px-3 py-2 text-sm font-medium shadow-sm disabled:opacity-60 dark:bg-zinc-900"
          >
            Duplicate
          </button>
        </div>
      </section>

      <section className="mt-6 rounded-xl border border-zinc-200 bg-white/60 p-5 dark:bg-zinc-950/40">
        <h2 className="text-lg font-medium">Blueprint, Marks, and Difficulty</h2>
        <p className="mt-1 text-sm text-zinc-600">
          Set section-wise marks and difficulty targets. Total marks: {totalBlueprintMarks}
        </p>
        <div className="mt-3 rounded-md border border-zinc-300 bg-zinc-50 p-3 text-sm dark:border-zinc-800 dark:bg-zinc-900">
          <p className="font-medium">Current Draft-to-Blueprint Mapping</p>
          <p className="mt-1">
            Blueprint allocated marks: {totalBlueprintMarks} | Current draft question marks:{" "}
            {totalQuestionMarks}
          </p>
          <p className="mt-1">
            Mapping status:{" "}
            {totalQuestionMarks === totalBlueprintMarks ? "Aligned" : "Needs adjustment"}
          </p>
        </div>
        <div className="mt-3 grid gap-3">
          {blueprintSections.map((section, idx) => (
            <div key={idx} className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <input
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
                value={section.name}
                onChange={(event) =>
                  setBlueprintSections((prev) =>
                    prev.map((item, itemIdx) =>
                      itemIdx === idx ? { ...item, name: event.target.value } : item,
                    ),
                  )
                }
                placeholder={`Section ${idx + 1} name`}
              />
              <input
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
                type="number"
                min={1}
                value={section.marks}
                onChange={(event) =>
                  setBlueprintSections((prev) =>
                    prev.map((item, itemIdx) =>
                      itemIdx === idx ? { ...item, marks: Number(event.target.value) || 0 } : item,
                    ),
                  )
                }
                placeholder="Marks"
              />
            </div>
          ))}
          <button
            type="button"
            className="w-fit rounded-md border border-zinc-400 px-3 py-1 text-sm"
            onClick={() => setBlueprintSections((prev) => [...prev, { name: "New Section", marks: 5 }])}
          >
            Add Section
          </button>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
            {(["easy", "medium", "hard"] as const).map((level) => (
              <label key={level} className="grid gap-1 text-sm">
                {level} %
                <input
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
                  type="number"
                  min={0}
                  max={100}
                  value={difficultyTarget[level]}
                  onChange={(event) =>
                    setDifficultyTarget((prev) => ({
                      ...prev,
                      [level]: Number(event.target.value) || 0,
                    }))
                  }
                />
              </label>
            ))}
          </div>
          <button
            type="button"
            disabled={isLoading || !selectedDraftId}
            onClick={saveBlueprint}
            className="w-fit rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            Save Blueprint Settings
          </button>
        </div>
      </section>

      <section className="mt-6 rounded-xl border border-zinc-200 bg-white/60 p-5 dark:bg-zinc-950/40">
        <h2 className="text-lg font-medium">Compliance Checklist</h2>
        <p className="mt-1 text-sm text-zinc-600">
          Run checks before approval/export. Trust states: warning, blocked, compliant.
        </p>
        <div className="mt-3">
          <button
            type="button"
            disabled={isRunningChecklist || !selectedDraftId}
            onClick={runChecklist}
            className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {isRunningChecklist ? "Running..." : "Run Checklist"}
          </button>
        </div>
        {checklist ? (
          <div className="mt-4 space-y-2">
            <p className="text-sm">
              Current status: <span className="font-medium">{checklist.status}</span>
            </p>
            {checklist.issues.length === 0 ? (
              <p className="text-sm text-emerald-700 dark:text-emerald-300">
                No issues found. Checklist is compliant.
              </p>
            ) : (
              checklist.issues.map((issue, idx) => (
                <div key={`${issue.code}-${idx}`} className="rounded-md border border-zinc-300 p-2 text-sm">
                  <p className="font-medium">
                    {issue.severity.toUpperCase()}: {issue.message}
                  </p>
                  {issue.target_type ? (
                    <button
                      type="button"
                      className="mt-2 rounded-md border border-zinc-400 px-2 py-1 text-xs"
                      onClick={() => jumpToFix(issue.target_id, issue.target_type)}
                    >
                      Jump to Fix
                    </button>
                  ) : null}
                </div>
              ))
            )}
          </div>
        ) : null}
      </section>

      <section className="mt-6 rounded-xl border border-zinc-200 bg-white/60 p-5 dark:bg-zinc-950/40">
        <h2 className="text-lg font-medium">Approval and Quality Guarantee Gate</h2>
        <p className="mt-1 text-sm text-zinc-600">
          AI outputs are drafts. Teacher review and acknowledgment are mandatory before export.
        </p>
        <label className="mt-3 flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={qualityAck}
            onChange={(event) => setQualityAck(event.target.checked)}
          />
          <span>I confirm this assessment has been reviewed and is suitable for final use.</span>
        </label>
        <button
          type="button"
          disabled={isLoading || !selectedDraftId}
          onClick={submitApproval}
          className="mt-3 rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          Submit Final Approval
        </button>
        <p className="mt-2 text-sm text-zinc-600">
          Approval state:{" "}
          {approvalState?.qualityPolicyAck
            ? `approved by ${approvalState.approvedByUserId ?? "teacher"}`
            : "not approved"}
        </p>
      </section>

      <section className="mt-6 rounded-xl border border-zinc-200 bg-white/60 p-5 dark:bg-zinc-950/40">
        <h2 className="text-lg font-medium">Questions</h2>
        {selectedQuestions.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-600">
            No questions yet. Select a draft and click Generate Questions.
          </p>
        ) : (
          <div className="mt-3 grid gap-4">
            {selectedQuestions.map((question) => (
              <div
                key={question.id}
                id={`question-editor-${question.id}`}
                className={`rounded-lg border bg-white p-3 shadow-sm dark:bg-zinc-950 ${
                  focusedQuestionId === question.id
                    ? "border-amber-400 ring-2 ring-amber-200 dark:ring-amber-900"
                    : "border-zinc-200"
                }`}
              >
                <p className="mb-2 text-xs text-zinc-500">
                  Q{question.position} - {question.difficulty} - {question.marks} marks
                </p>
                <textarea
                  className="w-full rounded-md border border-zinc-300 p-2 text-sm shadow-sm"
                  rows={3}
                  value={questionDrafts[question.id] ?? question.prompt}
                  onChange={(event) =>
                    setQuestionDrafts((prev) => ({ ...prev, [question.id]: event.target.value }))
                  }
                />
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => editQuestion(question.id)}
                    className="rounded-md border border-zinc-400 bg-zinc-50 px-3 py-1 text-sm shadow-sm disabled:opacity-60 dark:bg-zinc-900"
                  >
                    Save Edit
                  </button>
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => regenerateQuestion(question.id)}
                    className="rounded-md border border-zinc-400 bg-zinc-50 px-3 py-1 text-sm shadow-sm disabled:opacity-60 dark:bg-zinc-900"
                  >
                    Regenerate
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

    </main>
  );
}
