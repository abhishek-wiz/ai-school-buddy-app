export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-center px-6 py-16">
      <h1 className="text-3xl font-semibold text-zinc-900 dark:text-zinc-100">
        AI School Buddy
      </h1>
      <p className="mt-4 text-zinc-700 dark:text-zinc-300">
        Tenant-aware authentication foundation is active.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <a
          href="/sign-in"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white"
        >
          Sign in
        </a>
        <a
          href="/app"
          className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium"
        >
          Open protected app
        </a>
      </div>
    </main>
  );
}
