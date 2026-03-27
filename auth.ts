import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { headers } from "next/headers";

import { emitAuthEvent } from "@/lib/auth/auth-events";
import { getAuthSecret } from "@/lib/auth/auth-secret";
import { authorizeCredentials } from "@/lib/auth/credentials";

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  secret: getAuthSecret(),
  pages: {
    signIn: "/sign-in",
  },
  providers: [
    CredentialsProvider({
      name: "School credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const requestHeaders = await headers();
        const requestId = requestHeaders.get("x-request-id") ?? undefined;
        const email = credentials?.email ?? "";
        const password = credentials?.password ?? "";
        const claims = authorizeCredentials(email, password);

        if (!claims) {
          emitAuthEvent({
            event: "auth.session.sign-in.failure.v1",
            occurredAt: new Date().toISOString(),
            outcome: "failure",
            requestId,
            reason: "invalid-credentials",
          });
          return null;
        }

        emitAuthEvent({
          event: "auth.session.sign-in.success.v1",
          occurredAt: new Date().toISOString(),
          tenantId: claims.tenantId,
          actorId: claims.userId,
          outcome: "success",
          requestId,
        });

        return {
          id: claims.userId,
          email,
          tenantId: claims.tenantId,
          role: claims.role,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const claimsUser = user as {
          id?: string;
          tenantId?: string;
          role?: string;
        };
        if (claimsUser.id) {
          token.sub = claimsUser.id;
          token.userId = claimsUser.id;
        }
        if (claimsUser.tenantId) {
          token.tenantId = claimsUser.tenantId;
        }
        if (claimsUser.role) {
          token.role = claimsUser.role;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (!session.user) {
        session.user = {};
      }

      session.user.id =
        typeof token.userId === "string"
          ? token.userId
          : typeof token.sub === "string"
            ? token.sub
            : undefined;
      session.user.tenantId =
        typeof token.tenantId === "string" ? token.tenantId : undefined;
      session.user.role = typeof token.role === "string" ? token.role : undefined;

      return session;
    },
  },
  events: {
    async signOut(message) {
      const requestHeaders = await headers();
      emitAuthEvent({
        event: "auth.session.sign-out.success.v1",
        occurredAt: new Date().toISOString(),
        actorId: message.token?.sub,
        tenantId:
          typeof message.token?.tenantId === "string"
            ? message.token.tenantId
            : undefined,
        outcome: "success",
        requestId: requestHeaders.get("x-request-id") ?? undefined,
      });
    },
  },
};
