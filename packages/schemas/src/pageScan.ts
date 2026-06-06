import { z } from "zod";

export const PAGE_SCAN_SCHEMA_VERSION = "page_scan.v1" as const;
export const MAX_VISIBLE_TEXT_LENGTH = 60_000;
export const MAX_SELECTED_TEXT_LENGTH = 60_000;
export const MAX_HEADING_TEXT_LENGTH = 500;
export const MAX_DETECTED_FIELD_LENGTH = 1_000;

const optionalDetectedTextSchema = z.string().trim().min(1).max(MAX_DETECTED_FIELD_LENGTH).optional();

export const headingSchema = z.object({
  level: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
    z.literal(6),
  ]),
  text: z.string().trim().min(1).max(MAX_HEADING_TEXT_LENGTH),
});

export const detectedJobFieldsSchema = z
  .object({
    jobTitle: optionalDetectedTextSchema,
    company: optionalDetectedTextSchema,
    recruiterName: optionalDetectedTextSchema,
    pay: optionalDetectedTextSchema,
    location: optionalDetectedTextSchema,
    employmentType: optionalDetectedTextSchema,
    sourcePlatform: optionalDetectedTextSchema,
  })
  .strict();

export const pageScanSchema = z
  .object({
    schemaVersion: z.literal(PAGE_SCAN_SCHEMA_VERSION),
    url: z.string().url(),
    title: z.string().trim().min(1).max(1_000),
    selectedText: z.string().max(MAX_SELECTED_TEXT_LENGTH).optional(),
    visibleText: z.string().min(1).max(MAX_VISIBLE_TEXT_LENGTH),
    headings: z.array(headingSchema).max(200),
    detected: detectedJobFieldsSchema,
    contentHash: z.string().trim().min(1).max(256),
    timestamp: z.string().datetime({ offset: true }),
  })
  .strict();

export type Heading = z.infer<typeof headingSchema>;
export type DetectedJobFields = z.infer<typeof detectedJobFieldsSchema>;
export type PageScan = z.infer<typeof pageScanSchema>;

export function parsePageScan(input: unknown): PageScan {
  return pageScanSchema.parse(input);
}
