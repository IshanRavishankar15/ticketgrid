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

export type TicketStatus =
  | "new"
  | "open"
  | "in_progress"
  | "waiting_for_customer"
  | "resolved"
  | "closed";
export type TicketPriority = "low" | "normal" | "high" | "urgent";
export type Ticket = {
  id: number;
  key: string;
  title: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  category: number | null;
  category_name: string | null;
  requester: number;
  requester_name: string;
  requester_email: string;
  assignee: number | null;
  assignee_name: string | null;
  assignee_email: string | null;
  team: number | null;
  team_name: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  version: number;
  sla: TicketSLA | null;
};
export type TicketSLA = {
  response_due_at: string | null;
  resolution_due_at: string | null;
  first_response_at: string | null;
  resolution_completed_at: string | null;
  response_breached_at: string | null;
  resolution_breached_at: string | null;
  response_breached: boolean;
  resolution_breached: boolean;
};
export type SLAPolicy = {
  priority: TicketPriority;
  response_minutes: number;
  resolution_minutes: number;
  is_enabled: boolean;
};
export type WorkflowTransition = {
  from_status: TicketStatus;
  to_status: TicketStatus;
  allowed_roles: Exclude<Role, "requester">[];
};
export type TicketActivity = {
  id: number;
  action: string;
  changes: Record<string, { from?: unknown; to?: unknown }>;
  actor_name: string | null;
  created_at: string;
};
export type TicketComment = {
  id: number;
  author: number;
  author_name: string;
  body: string;
  is_internal: boolean;
  attachments: {
    id: number;
    original_name: string;
    content_type: string;
    size: number;
    url: string;
  }[];
  created_at: string;
};
export type Notification = {
  id: number;
  kind: string;
  message: string;
  ticket: number;
  ticket_key: string;
  created_at: string;
  read_at: string | null;
};
export type TicketCategory = { id: number; name: string; is_active: boolean };
export type TicketPage = {
  count: number;
  next: string | null;
  previous: string | null;
  results: Ticket[];
};

export type TicketAnalytics = {
  total: number;
  active: number;
  unassigned: number;
  statuses: Partial<Record<TicketStatus, number>>;
  priorities: Partial<Record<TicketPriority, number>>;
  workload: { assignee__display_name: string; count: number }[];
  sla_compliance: number | null;
  average_resolution_hours: number | null;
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
