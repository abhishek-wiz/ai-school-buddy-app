import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";

import { authOptions } from "../../../../../auth";
import { OnboardingSettingsForm } from "@/features/tenant-admin/onboarding-settings-form";

export default async function AdminOnboardingPage() {
  const session = await getServerSession(authOptions);
  if (session?.user?.role !== "school_admin" || !session.user.tenantId) {
    redirect("/app/access-denied?next=/app/admin/onboarding");
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-center px-6 py-16">
      <h1 className="text-3xl font-semibold">Pilot onboarding controls</h1>
      <p className="mt-4 text-zinc-700 dark:text-zinc-300">
        Configure board, grade, subject defaults, and pilot department rollout for your
        school tenant.
      </p>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        If access is restricted, contact your school admin for setup permissions.
      </p>
      <OnboardingSettingsForm tenantId={session.user.tenantId} />
    </main>
  );
}
