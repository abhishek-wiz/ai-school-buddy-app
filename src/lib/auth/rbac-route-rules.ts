import type { UserRole } from "@/lib/auth/types";

type RouteRule = {
  prefix: string;
  allowedRoles: ReadonlyArray<UserRole>;
};

const roleRouteRules: ReadonlyArray<RouteRule> = [
  { prefix: "/app/teacher", allowedRoles: ["teacher"] },
  { prefix: "/app/admin", allowedRoles: ["school_admin"] },
  { prefix: "/app/principal", allowedRoles: ["principal", "school_admin"] },
  { prefix: "/app/coordinator", allowedRoles: ["coordinator", "principal", "school_admin"] },
];

export function isRoleAllowedForPath(pathname: string, role: UserRole): boolean {
  const matchedRule = roleRouteRules.find((rule) => {
    return pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`);
  });
  if (!matchedRule) {
    return true;
  }

  return matchedRule.allowedRoles.includes(role);
}
