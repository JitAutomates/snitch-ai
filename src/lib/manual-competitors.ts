import { z } from "zod";
import { publicCompanyUrl, isBlockedCompanyHost } from "./peer-pricing";

export const MANUAL_COMPETITOR_LIMIT = 3;
export const AUTO_COMPETITOR_LIMIT = 10;
export const WORKFLOW_COMPETITOR_LIMIT = AUTO_COMPETITOR_LIMIT + MANUAL_COMPETITOR_LIMIT;

export const ManualCompetitorInput = z.object({
  name: z.string().trim().min(1, "Enter a company name.").max(120, "Company names must be 120 characters or fewer."),
  company_url: z.string().trim().max(2048).transform((value, ctx) => {
    const url = publicCompanyUrl(value);
    if (!url || !url.startsWith("https://") || isBlockedCompanyHost(url)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Enter a public HTTPS company website, not a social or directory page." });
      return z.NEVER;
    }
    return url;
  }),
}).strict();

export const ManualCompetitorId = z.object({ id: z.string().uuid() }).strict();
export type ManualCompetitor = { id: string; name: string; company_url: string | null };