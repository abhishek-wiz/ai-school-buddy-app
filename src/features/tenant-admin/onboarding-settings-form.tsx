"use client";

import { useState } from "react";
import { useEffect } from "react";

type OnboardingSettingsFormProps = {
  tenantId: string;
};

export function OnboardingSettingsForm({ tenantId }: OnboardingSettingsFormProps) {
  const [boardCurriculum, setBoardCurriculum] = useState("CBSE");
  const [gradeBands, setGradeBands] = useState("6-8");
  const [subjectDefaults, setSubjectDefaults] = useState("Mathematics,Science");
  const [pilotDepartments, setPilotDepartments] = useState("");
  const [rolloutState, setRolloutState] = useState<"draft" | "active">("draft");
  const [statusMessage, setStatusMessage] = useState("Idle");

  useEffect(() => {
    let isMounted = true;

    async function loadExistingSettings() {
      const response = await fetch(`/api/protected/tenant/${tenantId}/onboarding/settings`);
      if (!response.ok || !isMounted) {
        return;
      }

      const payload = (await response.json()) as {
        data?: {
          board_curriculum?: string;
          grade_bands?: string[];
          subject_defaults?: string[];
          pilot_departments?: string[];
          rollout_state?: "draft" | "active";
        };
      };

      if (!payload.data) {
        return;
      }

      setBoardCurriculum(payload.data.board_curriculum ?? "CBSE");
      setGradeBands((payload.data.grade_bands ?? ["6-8"]).join(","));
      setSubjectDefaults((payload.data.subject_defaults ?? ["Mathematics", "Science"]).join(","));
      setPilotDepartments((payload.data.pilot_departments ?? []).join(","));
      setRolloutState(payload.data.rollout_state ?? "draft");
    }

    void loadExistingSettings();

    return () => {
      isMounted = false;
    };
  }, [tenantId]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatusMessage("Saving...");

    const response = await fetch(`/api/protected/tenant/${tenantId}/onboarding/settings`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        board_curriculum: boardCurriculum,
        grade_bands: gradeBands.split(",").map((item) => item.trim()).filter(Boolean),
        subject_defaults: subjectDefaults
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
        pilot_departments: pilotDepartments
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
        rollout_state: rolloutState,
      }),
    });

    if (response.ok) {
      setStatusMessage("Saved successfully.");
      return;
    }

    const payload = (await response.json()) as {
      error?: { message?: string };
    };
    setStatusMessage(
      `${payload.error?.message ?? "Save failed."} What happened: access denied or invalid data. Why it matters: onboarding controls are restricted to protect tenant integrity. Next step: verify admin role and form values, then try again.`,
    );
  }

  return (
    <form className="mt-6 grid gap-4" onSubmit={handleSubmit}>
      <label className="grid gap-1">
        <span className="text-sm font-medium">Board / Curriculum</span>
        <input
          className="rounded border border-zinc-300 px-3 py-2"
          value={boardCurriculum}
          onChange={(event) => setBoardCurriculum(event.target.value)}
          required
        />
      </label>

      <label className="grid gap-1">
        <span className="text-sm font-medium">Grade Bands (comma-separated)</span>
        <input
          className="rounded border border-zinc-300 px-3 py-2"
          value={gradeBands}
          onChange={(event) => setGradeBands(event.target.value)}
          required
        />
      </label>

      <label className="grid gap-1">
        <span className="text-sm font-medium">Subject Defaults (comma-separated)</span>
        <input
          className="rounded border border-zinc-300 px-3 py-2"
          value={subjectDefaults}
          onChange={(event) => setSubjectDefaults(event.target.value)}
          required
        />
      </label>

      <label className="grid gap-1">
        <span className="text-sm font-medium">Pilot Departments (comma-separated)</span>
        <input
          className="rounded border border-zinc-300 px-3 py-2"
          value={pilotDepartments}
          onChange={(event) => setPilotDepartments(event.target.value)}
        />
      </label>

      <label className="grid gap-1">
        <span className="text-sm font-medium">Rollout State</span>
        <select
          className="rounded border border-zinc-300 px-3 py-2"
          value={rolloutState}
          onChange={(event) => setRolloutState(event.target.value as "draft" | "active")}
        >
          <option value="draft">Draft</option>
          <option value="active">Active</option>
        </select>
      </label>

      <button
        type="submit"
        className="rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white"
      >
        Save onboarding settings
      </button>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{statusMessage}</p>
    </form>
  );
}
