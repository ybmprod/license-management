import { z } from "zod";

export const ApplicabilityRulesSchema = z.object({
  sectors: z.array(z.string()).default(["ALL"]),
  councils: z.array(z.string()).default(["ALL"]),
  min_employees: z.number().int().nonnegative().default(0),
  min_turnover_usd: z.number().nonnegative().default(0),
});

export type ApplicabilityRules = z.infer<typeof ApplicabilityRulesSchema>;

export interface OrganizationProfile {
  sector: string;
  cityCouncil: string;
  employeeCount: number;
  annualTurnoverUsd: number;
}

export interface LicenseTypeCandidate {
  id: string;
  code: string;
  name: string;
  applicabilityRules: unknown;
}

/**
 * Evaluates whether a single license type applies to an SME's onboarding profile.
 */
export function isLicenseApplicable(
  profile: OrganizationProfile,
  rawRules: unknown
): boolean {
  const rules = ApplicabilityRulesSchema.parse(rawRules ?? {});

  const sectorMatches =
    rules.sectors.includes("ALL") ||
    rules.sectors.map((s) => s.toUpperCase()).includes(profile.sector.toUpperCase());

  if (!sectorMatches) return false;

  const councilMatches =
    rules.councils.includes("ALL") ||
    rules.councils
      .map((c) => c.toLowerCase())
      .includes(profile.cityCouncil.trim().toLowerCase());

  if (!councilMatches) return false;

  if (profile.employeeCount < rules.min_employees) return false;
  if (profile.annualTurnoverUsd < rules.min_turnover_usd) return false;

  return true;
}

/**
 * Filters all available license types to generate the tailored onboarding checklist.
 */
export function generateApplicableChecklist<T extends LicenseTypeCandidate>(
  profile: OrganizationProfile,
  candidates: T[]
): T[] {
  return candidates.filter((candidate) =>
    isLicenseApplicable(profile, candidate.applicabilityRules)
  );
}
