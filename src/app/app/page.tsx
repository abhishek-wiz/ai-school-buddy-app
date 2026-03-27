import { getServerSession } from "next-auth";
import Link from "next/link";

import { authOptions } from "../../../auth";

export default async function AppHomePage() {
  const session = await getServerSession(authOptions);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center px-6 py-16">
      <h1 className="text-3xl font-semibold">Tenant-scoped workspace</h1>
      <p className="mt-4 text-zinc-700 dark:text-zinc-300">
        You are signed in and scoped to your school tenant.
      </p>
      <pre className="mt-6 overflow-auto rounded-md bg-zinc-100 p-4 text-sm dark:bg-zinc-900">
        {JSON.stringify(
          {
            userId: session?.user?.id ?? null,
            tenantId: session?.user?.tenantId ?? null,
            role: session?.user?.role ?? null,
          },
          null,
          2,
        )}
      </pre>
      <div className="mt-6">
        <Link
          href="/app/teacher/drafts"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white"
        >
          Open teacher draft workbench
        </Link>
      </div>
    </main>
  );
}
