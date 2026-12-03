export const SECTOR_LABELS: Record<string, string> = {
  RETAIL: "Retail",
  MANUFACTURING: "Manufacturing",
  CONSTRUCTION: "Construction",
  ICT_SERVICES: "ICT Services",
  OTHER: "Other",
};

/**
 * Formats a database Sector enum value into a human-readable Title Case label.
 */
export function formatSector(sector: string): string {
  return SECTOR_LABELS[sector] ?? sector;
}
