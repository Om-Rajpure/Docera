export type ClinicStatus = "draft" | "published" | "paused" | "suspended" | "archived";

export type ClinicRole = "owner" | "doctor" | "receptionist" | "clinic_admin";

export type MembershipStatus = "invited" | "active" | "suspended" | "revoked";

export type QueueSessionStatus = "planned" | "open" | "paused" | "closed" | "cancelled";

export type QueueEntrySource = "online" | "qr" | "walk_in" | "staff";

export type QueueEntryStatus =
  | "waiting"
  | "called"
  | "in_consultation"
  | "completed"
  | "skipped"
  | "cancelled"
  | "no_show";

export type BookingRequestStatus = "pending" | "accepted" | "rejected" | "cancelled" | "expired";

export type PlatformAdminRole =
  | "super_admin"
  | "ops_admin"
  | "support_agent"
  | "readonly_analyst"
  | "billing_ops";

export interface ApiMeta {
  request_id: string;
  api_version: string;
}

export interface ApiResponse<T> {
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details: Record<string, unknown>;
  request_id: string;
}

export interface ApiErrorResponse {
  error: ApiErrorBody;
}

export interface ClinicMembershipSummary {
  membership_id: string;
  clinic_id: string;
  clinic_name: string;
  clinic_slug: string;
  clinic_status: ClinicStatus;
  role: ClinicRole;
  status: MembershipStatus;
  permissions: string[];
}

export interface UserProfile {
  id: string;
  full_name: string;
  email: string | null;
  phone_e164: string | null;
  status: string;
  email_verified_at: string | null;
  platform_role: PlatformAdminRole | null;
  memberships: ClinicMembershipSummary[];
}

export interface QueueEntryDTO {
  id: string;
  clinic_id: string;
  queue_session_id: string;
  patient_id: string;
  patient_display_name: string;
  patient_phone_masked: string | null;
  has_phone: boolean;
  booking_request_id: string | null;
  token_number: number;
  token_label: string;
  source: QueueEntrySource;
  status: QueueEntryStatus;
  priority: number;
  people_ahead: number;
  joined_at: string;
  called_at: string | null;
  consultation_started_at: string | null;
  completed_at: string | null;
  last_status_changed_at: string;
}

export interface QueueSessionDTO {
  id: string;
  clinic_id: string;
  service_date: string;
  session_sequence: number;
  status: QueueSessionStatus;
  next_token_number: number;
  queue_version: number;
  opened_at: string | null;
  closed_at: string | null;
  waiting_count: number;
  called_count: number;
  in_consultation_count: number;
  completed_count: number;
  skipped_count: number;
  pending_requests_count: number;
  current_entry: QueueEntryDTO | null;
}

export interface QueueSnapshotDTO {
  session: QueueSessionDTO;
  entries: QueueEntryDTO[];
}

export interface PublicPatientTrackingDTO {
  clinic_name: string;
  clinic_address: string | null;
  public_instructions: string | null;
  token_label: string;
  status: QueueEntryStatus;
  people_ahead: number;
  currently_called_token: string | null;
  queue_status: QueueSessionStatus;
  last_updated_at: string;
  can_cancel: boolean;
}

export type QueueWsEventType =
  | "queue.snapshot_required"
  | "queue.entry.created"
  | "queue.entry.updated"
  | "queue.position.changed"
  | "queue.current.changed"
  | "queue.paused"
  | "queue.resumed"
  | "queue.closed"
  | "booking.requested";

export interface QueueWsEvent<T = Record<string, unknown>> {
  event: QueueWsEventType;
  event_id: string;
  queue_version: number;
  occurred_at: string;
  data: T;
}
