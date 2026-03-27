import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";

import { authOptions } from "../../../../../auth";
import { TeacherDraftWorkbench } from "@/features/assessments/teacher-draft-workbench";

export default async function TeacherDraftsPage() {
  const session = await getServerSession(authOptions);
  const tenantId = session?.user?.tenantId;

  if (!tenantId) {
    redirect("/sign-in?reason=session-required&next=/app/teacher/drafts");
  }

  return <TeacherDraftWorkbench tenantId={tenantId} />;
}
