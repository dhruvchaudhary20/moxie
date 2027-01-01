export type UserRole = "student" | "professional" | "general" | "specialist";
export type RoleOption = {
  id: UserRole;
  label: string;
  description: string;
};
export const roles: RoleOption[];
export const roleIds: UserRole[];
export const specialistSuggestions: string[];
export const roomTags: string[];
export type SupportResource = {
  id: string;
  title: string;
  detail: string;
  url: string | null;
  webUrl: string | null;
};
export const supportResources: SupportResource[];
