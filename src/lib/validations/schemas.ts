import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const registerSchema = z
  .object({
    full_name: z.string().trim().min(2, "Full name is required").max(100),
    email: z.string().trim().email("Enter a valid email address"),
    phone: z
      .string()
      .trim()
      .min(7, "Enter a valid contact number")
      .max(20),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .regex(/[A-Z]/, "Include at least one uppercase letter")
      .regex(/[0-9]/, "Include at least one number"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const deviceSchema = z.object({
  brand: z.string().trim().min(2, "Brand is required").max(60),
  model: z.string().trim().min(1, "Model is required").max(80),
  device_type: z.enum(["smartphone", "tablet", "other"]),
  color: z.string().trim().max(40).optional().or(z.literal("")),
  description: z.string().trim().max(500).optional().or(z.literal("")),
});

export const addressSchema = z.object({
  label: z.string().trim().min(2, "Address label is required").max(40),
  formatted_address: z.string().trim().min(5, "Address is required").max(300),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  landmarks: z.string().trim().max(250).optional().or(z.literal("")),
  is_default: z.boolean().optional(),
});

export const bookingSchema = z
  .object({
    device_id: z.string().uuid("Select a registered device"),
    service_ids: z
      .array(z.string().uuid())
      .min(1, "Select at least one repair service"),
    service_type: z.enum(["walk_in", "home_service"]),
    preferred_date: z.string().min(1, "Select a preferred date"),
    preferred_time_slot: z.string().min(1, "Select an available time slot"),
    issue_description: z
      .string()
      .trim()
      .min(10, "Please describe the device issue (at least 10 characters)")
      .max(1000),
    service_address: z.string().trim().max(300).optional().nullable(),
    latitude: z.number().min(-90).max(90).optional().nullable(),
    longitude: z.number().min(-180).max(180).optional().nullable(),
    location_instructions: z.string().trim().max(300).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.service_type === "home_service") {
      if (!data.service_address || data.service_address.trim().length < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Home service requires a service address",
          path: ["service_address"],
        });
      }
      if (data.latitude == null || data.longitude == null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Please pin your exact location on the map",
          path: ["latitude"],
        });
      }
    }
  });

export const repairQuoteSchema = z.object({
  appointment_id: z.string().uuid(),
  diagnosis: z.string().trim().min(10, "Provide a thorough diagnosis").max(1500),
  identified_problem: z.string().trim().min(5, "Identify the core problem").max(500),
  recommended_solution: z.string().trim().min(5, "Describe the recommended solution").max(1000),
  required_parts: z.string().trim().max(500).optional().or(z.literal("")),
  estimated_amount: z.coerce.number().positive("Estimated amount must be greater than 0"),
  estimated_completion_hours: z.coerce.number().positive().max(240).optional(),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
});

export const gcashPaymentSchema = z.object({
  appointment_id: z.string().uuid(),
  amount: z.coerce.number().positive("Amount must be greater than 0"),
  transaction_reference: z
    .string()
    .trim()
    .min(6, "Enter the valid GCash reference number")
    .max(64),
  notes: z.string().trim().max(300).optional().or(z.literal("")),
});

export const cashPaymentSchema = z.object({
  appointment_id: z.string().uuid(),
  amount: z.coerce.number().positive("Cash amount must be greater than 0"),
  notes: z.string().trim().max(300).optional().or(z.literal("")),
});

export const refundSchema = z.object({
  payment_id: z.string().uuid(),
  amount: z.coerce.number().positive("Refund amount must be positive"),
  reason: z.string().trim().min(5, "Provide a refund reason").max(500),
});

export const createStaffSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(100),
  email: z.string().trim().email("Enter a valid email"),
  phone: z.string().trim().min(7, "Enter a valid phone number").max(20),
  specialization: z.string().trim().max(120).optional().or(z.literal("")),
  password: z.string().min(8, "Initial password must be at least 8 characters"),
});

export const serviceSchema = z.object({
  category_id: z.string().uuid("Select a category"),
  name: z.string().trim().min(2, "Service name is required").max(120),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  estimated_price: z.coerce.number().nonnegative("Price cannot be negative"),
  estimated_duration_minutes: z.coerce.number().int().min(10).max(1440),
  is_available: z.boolean().default(true),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2, "Category name is required").max(80),
  slug: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional().or(z.literal("")),
  is_active: z.boolean().default(true),
});

export const reviewSchema = z.object({
  appointment_id: z.string().uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(600).optional().or(z.literal("")),
});
