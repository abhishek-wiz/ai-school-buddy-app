import Link from "next/link";

import { CredentialsSignInForm } from "@/features/auth/credentials-sign-in-form";
import { getSignInGuidance } from "@/lib/auth/sign-in-guidance";
import { sanitizeNextPath } from "@/lib/auth/safe-next-path";

type SignInPageProps = {
  searchParams: Promise<{
    reason?: string;
    error?: string;
    next?: string;
  }>;
};

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const params = await searchParams;
  const guidance = getSignInGuidance(params.reason, params.error);
  const nextPath = sanitizeNextPath(params.next);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center px-6 py-16">
      <h1 className="text-3xl font-semibold text-zinc-900 dark:text-zinc-100">
        Sign in required
      </h1>
      <p className="mt-4 text-zinc-700 dark:text-zinc-300">{guidance}</p>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        Why this matters: tenant-safe access prevents cross-school data exposure.
      </p>
      <CredentialsSignInForm callbackUrl={nextPath} />
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href="/"
          className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium"
        >
          Back to home
        </Link>
      </div>
    </main>
  );
}
