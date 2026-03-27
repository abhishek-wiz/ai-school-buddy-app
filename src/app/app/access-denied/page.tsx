import Link from "next/link";

type AccessDeniedPageProps = {
  searchParams: Promise<{
    next?: string;
  }>;
};

export default async function AccessDeniedPage({
  searchParams,
}: AccessDeniedPageProps) {
  const params = await searchParams;
  const nextPath = params.next ?? "/app";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center px-6 py-16">
      <h1 className="text-3xl font-semibold text-zinc-900 dark:text-zinc-100">
        Access restricted
      </h1>
      <p className="mt-4 text-zinc-700 dark:text-zinc-300">
        You do not have permission to open this area.
      </p>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        Why this matters: role restrictions protect sensitive school workflows.
      </p>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        Next step: return to your permitted workspace or contact your school admin.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/app"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white"
        >
          Go to workspace
        </Link>
        <span className="rounded-md border border-zinc-300 px-4 py-2 text-sm">
          Blocked path: {nextPath}
        </span>
      </div>
    </main>
  );
}
