export type Role = "requester" | "agent" | "team_lead" | "org_admin";

export type Organization = {
  id: number;
  name: string;
  slug: string;
  role: Role;
  created_at: string;
};

export type Member = {
  id: number;
  user_id: number;
  email: string;
  display_name: string;
  role: Role;
  is_active: boolean;
  joined_at: string;
};

export type Team = {
  id: number;
  name: string;
  slug: string;
  description: string;
  member_count: number;
  created_at: string;
};

export type TeamMember = {
  id: number;
  user_id: number;
  email: string;
  display_name: string;
  role: Role | null;
  added_at: string;
};

export type Invitation = {
  id: number;
  email: string;
  role: Role;
  invited_by_name: string;
  created_at: string;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
};

export type CurrentUser = {
  id: number;
  email: string;
  display_name: string;
  organizations: Pick<Organization, "id" | "name" | "slug" | "role">[];
};
