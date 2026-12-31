import { z } from "zod";
import { CATEGORIES } from "./categories";
import { ALLOWED_MEDIA_MIMES, MAX_MEDIA_FILES, MAX_TOTAL_MEDIA_BYTES } from "./media";

export const Category = z.enum(CATEGORIES);

export const Status = z.enum(["confirmed", "unclear", "missing"]);
export type StatusType = z.infer<typeof Status>;

export const Priority = z.enum(["high", "medium", "low"]);
export type PriorityType = z.infer<typeof Priority>;

export const Evidence = z.object({
  source: z.enum(["request", "reply"]),
  replyIndex: z.number().int().nullable(),
  quote: z.string(),
  start: z.number().int().nonnegative(),
  end: z.number().int().nonnegative(),
});
export type EvidenceType = z.infer<typeof Evidence>;

export const Point = z.object({
  id: z.string(),
  category: Category,
  status: Status,
  statement: z.string().max(300),
  evidence: z.array(Evidence),
  origin: z.enum(["ai", "rule", "user"]),
  edited: z.boolean(),
  conflict: z.boolean().optional(),
});
export type PointType = z.infer<typeof Point>;

export const Question = z.object({
  id: z.string(),
  pointIds: z.array(z.string()),
  text: z.string().max(300),
  priority: Priority,
  reason: z.string().max(200),
});
export type QuestionType = z.infer<typeof Question>;

export const Project = z.object({
  version: z.literal(1),
  requestText: z.string(),
  replies: z.array(z.string()),
  points: z.array(Point),
  questions: z.array(Question),
  briefOverrides: z.record(z.string(), z.string()),
});
export type ProjectType = z.infer<typeof Project>;

// Looser model output schemas (code assigns IDs and verified offsets)
export const ModelPoint = z.object({
  ref: z.string().min(1).max(60),
  category: Category,
  status: Status,
  statement: z.string().min(1).max(300),
  quote: z.string().max(500).nullable().optional(),
  conflict: z.boolean().optional(),
});
export type ModelPointType = z.infer<typeof ModelPoint>;

export const ModelQuestion = z.object({
  pointRefs: z.array(z.string()).max(10),
  text: z.string().min(1).max(300),
  priority: Priority,
  reason: z.string().min(1).max(200),
});
export type ModelQuestionType = z.infer<typeof ModelQuestion>;

export const ModelAnalysisOutput = z.object({
  points: z.array(ModelPoint).max(60),
  questions: z.array(ModelQuestion).max(20),
});
export type ModelAnalysisOutputType = z.infer<typeof ModelAnalysisOutput>;

export const ModelMultimodalAnalysisOutput = ModelAnalysisOutput.extend({
  sourceTranscript: z.string().max(12000),
});
export type ModelMultimodalAnalysisOutputType = z.infer<
  typeof ModelMultimodalAnalysisOutput
>;

export const ModelReplyUpdate = z.object({
  targetPointId: z.string().nullable().optional(),
  category: Category,
  status: z.enum(["confirmed", "unclear"]),
  statement: z.string().min(1).max(300),
  quote: z.string().min(1).max(500),
  conflict: z.boolean().optional(),
});
export type ModelReplyUpdateType = z.infer<typeof ModelReplyUpdate>;

export const ModelReplyOutput = z.object({
  updates: z.array(ModelReplyUpdate).max(40),
  newQuestions: z.array(ModelQuestion).max(12).optional().default([]),
});
export type ModelReplyOutputType = z.infer<typeof ModelReplyOutput>;

// API request / response schemas
export const MIN_REQUEST_LENGTH = 20;
export const MAX_REQUEST_LENGTH = 8000;
export const MIN_REPLY_LENGTH = 5;
export const MAX_REPLY_LENGTH = 8000;
export const MAX_BODY_BYTES = 100 * 1024; // 100 KB

export const MediaAttachment = z.object({
  name: z.string().min(1).max(140),
  mimeType: z
    .string()
    .refine((m) => ALLOWED_MEDIA_MIMES.includes(m), {
      message: "Unsupported file type.",
    }),
  sizeBytes: z.number().int().positive().max(MAX_TOTAL_MEDIA_BYTES),
  dataBase64: z.string().min(1),
});
export type MediaAttachmentType = z.infer<typeof MediaAttachment>;

export const AnalyseRequest = z
  .object({
    text: z
      .string()
      .max(MAX_REQUEST_LENGTH, {
        message: `Please keep the request under ${MAX_REQUEST_LENGTH.toLocaleString()} characters.`,
      })
      .optional()
      .default(""),
    attachments: z.array(MediaAttachment).max(MAX_MEDIA_FILES).optional().default([]),
  })
  .superRefine((data, ctx) => {
    const hasFiles = data.attachments.length > 0;
    if (!hasFiles && data.text.trim().length < MIN_REQUEST_LENGTH) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Please enter at least ${MIN_REQUEST_LENGTH} characters or attach a file.`,
        path: ["text"],
      });
    }
    const decodedTotal = data.attachments.reduce((sum, att) => {
      const padding = att.dataBase64.endsWith("==")
        ? 2
        : att.dataBase64.endsWith("=")
          ? 1
          : 0;
      const estimated = Math.max(0, Math.floor((att.dataBase64.length * 3) / 4) - padding);
      return sum + estimated;
    }, 0);
    if (decodedTotal > MAX_TOTAL_MEDIA_BYTES) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Total attachment size must stay under 3 MB.",
        path: ["attachments"],
      });
    }
  });

export const ReplyRequest = z.object({
  project: Project,
  reply: z
    .string()
    .refine((s) => s.trim().length >= MIN_REPLY_LENGTH, {
      message: `Please enter a client reply of at least ${MIN_REPLY_LENGTH} characters.`,
    })
    .refine((s) => s.length <= MAX_REPLY_LENGTH, {
      message: `Please keep the reply under ${MAX_REPLY_LENGTH.toLocaleString()} characters.`,
    }),
});

export const ChangeRecord = z.object({
  pointId: z.string(),
  before: Point.nullable(),
  after: Point,
  needsAccept: z.boolean(),
});
export type ChangeRecordType = z.infer<typeof ChangeRecord>;

export const AnalyseResponse = z.object({
  points: z.array(Point),
  questions: z.array(Question),
  sourceText: z.string().optional(),
});
export type AnalyseResponseType = z.infer<typeof AnalyseResponse>;

export const ReplyResponse = z.object({
  points: z.array(Point),
  questions: z.array(Question),
  changes: z.array(ChangeRecord),
});
export type ReplyResponseType = z.infer<typeof ReplyResponse>;

export const ApiErrorCode = z.enum([
  "INVALID_INPUT",
  "TOO_LARGE",
  "RATE_LIMITED",
  "MODEL_ERROR",
  "TIMEOUT",
]);
export type ApiErrorCodeType = z.infer<typeof ApiErrorCode>;
