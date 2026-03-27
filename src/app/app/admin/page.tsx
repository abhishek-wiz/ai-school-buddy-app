import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";

import { authOptions } from "../../../../auth";

export default async function AdminPage() {
  const session = await getServerSession(authOptions);
  if (session?.user?.role !== "school_admin") {
    redirect("/app/access-denied?next=/app/admin");
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center px-6 py-16">
      <h1 className="text-3xl font-semibold">School admin area</h1>
      <p className="mt-4 text-zinc-700 dark:text-zinc-300">
        This surface is restricted to the school admin role.
      </p>
    </main>
  );
}
