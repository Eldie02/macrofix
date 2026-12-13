export type UserRole = "admin" | "staff" | "customer";

export type ServiceType = "walk_in" | "home_service";

export type AppointmentStatus =
  | "pending"
  | "approved"
  | "assigned"
  | "accepted"
  | "rejected"
  | "cancelled";

export type RepairStatus =
  | "awaiting_technician"
  | "on_the_way"
  | "arrived"
  | "diagnosing"
  | "awaiting_customer_approval"
  | "repairing"
  | "completed";

export type QuoteApprovalStatus =
  | "pending"
  | "approved"
  | "declined"
  | "clarification_requested"
  | "superseded";

export type PaymentMethod = "cash" | "gcash";

export type PaymentRecordStatus =
  | "pending_verification"
  | "completed"
  | "rejected";

export type RefundStatus = "pending" | "completed" | "rejected";

export type AppointmentPaymentSummaryStatus =
  | "unpaid"
  | "partially_paid"
  | "paid"
  | "refund_pending"
  | "partially_refunded"
  | "refunded"
  | "overpaid";

export interface Profile {
  id: string;
  role: UserRole;
  full_name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  specialization: string | null;
  created_at: string;
  updated_at: string;
}

export interface CustomerAddress {
  id: string;
  customer_id: string;
  label: string;
  formatted_address: string;
  latitude: number;
  longitude: number;
  landmarks: string | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface Device {
  id: string;
  customer_id: string;
  brand: string;
  model: string;
  device_type: "smartphone" | "tablet" | "other";
  color: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface ServiceCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface RepairService {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  estimated_price: number;
  estimated_duration_minutes: number;
  is_available: boolean;
  created_at: string;
  updated_at: string;
  category?: ServiceCategory;
}

export interface AppointmentServiceItem {
  id: string;
  appointment_id: string;
  service_id: string;
  booked_price: number;
  estimated_duration_minutes: number;
  service?: RepairService;
}

export interface Appointment {
  id: string;
  reference_number: string;
  customer_id: string;
  device_id: string;
  service_type: ServiceType;
  preferred_date: string;
  preferred_time_slot: string;
  service_address: string | null;
  latitude: number | null;
  longitude: number | null;
  location_instructions: string | null;
  issue_description: string;
  appointment_status: AppointmentStatus;
  repair_status: RepairStatus;
  rejection_reason: string | null;
  estimated_total: number;
  final_total: number | null;
  before_photo_path: string | null;
  after_photo_path: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  customer?: Profile;
  device?: Device;
  appointment_services?: AppointmentServiceItem[];
  staff_assignments?: StaffAssignment[];
  repair_quotes?: RepairQuote[];
  payments?: PaymentRecord[];
}

export interface StaffAssignment {
  id: string;
  appointment_id: string;
  technician_id: string;
  assigned_by: string;
  assignment_status: "assigned" | "accepted" | "declined" | "reassigned" | "completed";
  decline_reason: string | null;
  is_active: boolean;
  assigned_at: string;
  accepted_at: string | null;
  completed_at: string | null;
  technician?: Profile;
}

export interface RepairStatusHistory {
  id: string;
  appointment_id: string;
  previous_status: string | null;
  new_status: string;
  updated_by: string;
  notes: string | null;
  created_at: string;
  actor?: Profile;
}

export interface RepairQuote {
  id: string;
  appointment_id: string;
  technician_id: string;
  version: number;
  diagnosis: string;
  identified_problem: string;
  recommended_solution: string;
  required_parts: string | null;
  estimated_amount: number;
  final_amount: number | null;
  estimated_completion_hours: number | null;
  notes: string | null;
  approval_status: QuoteApprovalStatus;
  customer_response_note: string | null;
  responded_at: string | null;
  created_at: string;
  updated_at: string;
  technician?: Profile;
}

export interface PaymentRecord {
  id: string;
  appointment_id: string;
  recorded_by: string;
  method: PaymentMethod;
  amount: number;
  status: PaymentRecordStatus;
  transaction_reference: string | null;
  proof_path: string | null;
  verified_by: string | null;
  verified_at: string | null;
  rejection_reason: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  refunds?: PaymentRefund[];
}

export interface PaymentRefund {
  id: string;
  payment_id: string;
  authorized_by: string;
  amount: number;
  reason: string;
  status: RefundStatus;
  created_at: string;
  updated_at: string;
}

export interface NotificationItem {
  id: string;
  recipient_id: string;
  title: string;
  message: string;
  type: string;
  appointment_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  previous_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  created_at: string;
  actor?: Profile;
}

export interface Review {
  id: string;
  appointment_id: string;
  customer_id: string;
  technician_id: string | null;
  rating: number;
  comment: string | null;
  created_at: string;
}

export interface BusinessSettings {
  id: string;
  business_name: string;
  slogan: string;
  shop_address: string;
  shop_latitude: number;
  shop_longitude: number;
  contact_phone: string;
  contact_email: string;
  operating_hours: string;
  gcash_account_name: string;
  gcash_account_number: string;
  gcash_instructions: string;
  walk_in_enabled: boolean;
  home_service_enabled: boolean;
  updated_at: string;
}
