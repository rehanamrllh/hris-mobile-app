export type AccessRole =
  | "employee"
  | "supervisor"
  | "manager"
  | "director"
  | "admin";

const VALID_ACCESS_ROLES: AccessRole[] = [
  "employee",
  "supervisor",
  "manager",
  "director",
  "admin",
];

export function getTrustedAccessRole(
  appMetadata: Record<string, unknown> | undefined,
): AccessRole {
  const assignedRole =
    typeof appMetadata?.access_role === "string"
      ? appMetadata.access_role.trim().toLowerCase()
      : "";

  return VALID_ACCESS_ROLES.includes(assignedRole as AccessRole)
    ? (assignedRole as AccessRole)
    : "employee";
}

export function canEditAllPendingLeaveRequests(
  appMetadata: Record<string, unknown> | undefined,
): boolean {
  const division =
    typeof appMetadata?.division === "string"
      ? appMetadata.division.trim().toLowerCase()
      : "";

  return (
    canAccessEmployeeDirectory(getTrustedAccessRole(appMetadata)) ||
    division === "it"
  );
}

export function canAccessEmployeeDirectory(role: AccessRole): boolean {
  return ["manager", "director", "admin"].includes(role);
}
