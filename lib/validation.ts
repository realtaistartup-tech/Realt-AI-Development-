import { z } from "zod";

import { HOME_TYPES } from "@/lib/home-type";

import type { PriorityConfidence } from "@/types";

const MAX_LIST_ITEMS = 10;
const MAX_TAG_LENGTH = 60;

const tagSchema = z.string().trim().min(1).max(MAX_TAG_LENGTH);

export const priorityWeightSchema = z.object({
  category: z.enum(["budget", "commute", "space", "safety", "schools", "lifestyle"]),
  importance: z.number().int().min(1).max(5),
});

export const userPrioritiesSchema = z
  .object({
    budgetMin: z.number().nonnegative().max(50_000_000),
    budgetMax: z.number().positive().max(50_000_000),
    // Without this the server can't tell a rent search from a buy search.
    housingIntent: z.enum(["buy", "rent"]).optional(),
    commuteMaxMinutes: z.number().int().positive().max(240),
    commuteMode: z.enum(["drive", "transit", "walk", "bike"]),
    minBedrooms: z.number().int().min(0).max(10),
    minBathrooms: z.number().min(0).max(10),
    mustHaves: z.array(tagSchema).max(MAX_LIST_ITEMS),
    dealBreakers: z.array(tagSchema).max(MAX_LIST_ITEMS),
    lifestyleTags: z.array(tagSchema).max(MAX_LIST_ITEMS),
    weights: z.array(priorityWeightSchema).max(6),
  })
  .refine((data) => data.budgetMin <= data.budgetMax, {
    message: "budgetMin must not exceed budgetMax",
    path: ["budgetMin"],
  });

export type UserPrioritiesInput = z.infer<typeof userPrioritiesSchema>;

export const priorityConfidenceSchema: z.ZodType<PriorityConfidence> = z.object({
  budget: z.boolean(),
  commute: z.boolean(),
  space: z.boolean(),
  weights: z.boolean(),
});

export const priorityIntakeRequestSchema = z.object({
  answers: z
    .string()
    .trim()
    .min(1, "Please describe what you're looking for.")
    .max(4000, "Please keep your answer under 4000 characters."),
});

export type PriorityIntakeRequest = z.infer<typeof priorityIntakeRequestSchema>;

export const recommendationRequestSchema = z.object({
  priorities: userPrioritiesSchema,
  // Optional: a saved search loaded from a past session, or any caller
  // that predates confidence tracking, won't have this. The decision
  // report treats a missing value as fully confirmed — see
  // hooks/use-priorities-store.ts for the same default.
  confidence: priorityConfidenceSchema.optional(),
  // "broker" = Realt AI Work. Only narrows the listings to the agency in the
  // session cookie; the server never trusts an agency id from the body.
  audience: z.enum(["seeker", "broker"]).optional(),
  // Where the person wants to live and how wide to look, from the chat.
  place: z.string().trim().max(200).optional(),
  scope: z.enum(["only", "nearby", "wider"]).optional(),
  // False when no workplace was given, so commute is left out of the scoring.
  commuteKnown: z.boolean().optional(),
  // Realt AI Work: the kind of home the client asked for. Homes of another kind are left out.
  homeType: z.enum(HOME_TYPES).optional(),
});

export type RecommendationRequest = z.infer<typeof recommendationRequestSchema>;

/** What the chat learned beyond the scored priorities (see hooks/use-priorities-store.ts). Size-limited. */
export const reportContextSchema = z.object({
  tenure: z.enum(["rent", "buy"]).optional(),
  place: z.string().trim().max(200).optional(),
  profile: z
    .record(z.string().max(60), z.string().max(600))
    .refine((value) => Object.keys(value).length <= 40, "Too many answers")
    .optional(),
  householdSize: z.number().int().min(0).max(50).nullable().optional(),
  scope: z.enum(["only", "nearby", "wider"]).optional(),
  audience: z.enum(["seeker", "broker"]).optional(),
});

/** An agency shares a report with its client: the server rebuilds the report from these answers. */
export const shareReportRequestSchema = z.object({
  request: recommendationRequestSchema,
  context: reportContextSchema,
  locale: z.enum(["sv", "en"]),
});

export const saveSearchRequestSchema = z.object({
  priorities: userPrioritiesSchema,
});

export type SaveSearchRequest = z.infer<typeof saveSearchRequestSchema>;
