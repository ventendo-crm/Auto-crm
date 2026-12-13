import { z } from "zod";
import { COLLEAGUE_REQUEST_KINDS } from "@/lib/colleague-requests";

export const createColleagueRequestSchema = z
  .object({
    assigneeId: z.string().trim().min(1),
    kind: z.enum(COLLEAGUE_REQUEST_KINDS),
    message: z.string().trim().max(500).optional().default(""),
  })
  .superRefine((value, ctx) => {
    if (value.kind === "CUSTOM" && !value.message) {
      ctx.addIssue({
        code: "custom",
        message: "Напишите, что нужно сделать",
        path: ["message"],
      });
    }
  });
