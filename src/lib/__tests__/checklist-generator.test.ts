import { describe, expect, it } from "vitest";
import { generateApplicableChecklist } from "../checklist-generator";

const SAMPLE_LICENSES = [
  {
    id: "1",
    code: "ZIMRA_ITF263",
    name: "ZIMRA Tax Clearance (ITF263)",
    applicabilityRules: { sectors: ["ALL"], councils: ["ALL"], min_employees: 0 },
  },
  {
    id: "2",
    code: "HARARE_SHOP",
    name: "Harare City Council Shop License",
    applicabilityRules: {
      sectors: ["RETAIL", "MANUFACTURING"],
      councils: ["Harare"],
      min_employees: 1,
    },
  },
  {
    id: "3",
    code: "EMA_PERMIT",
    name: "EMA Environmental Permit",
    applicabilityRules: {
      sectors: ["MANUFACTURING", "CONSTRUCTION"],
      councils: ["ALL"],
      min_employees: 5,
    },
  },
  {
    id: "4",
    code: "PRAZ_REG",
    name: "PRAZ Supplier Registration",
    applicabilityRules: {
      sectors: ["CONSTRUCTION", "ICT_SERVICES"],
      councils: ["ALL"],
      min_employees: 1,
    },
  },
  {
    id: "5",
    code: "POTRAZ_DATA_CONTROLLER",
    name: "POTRAZ Data Controller Licence",
    applicabilityRules: {
      sectors: ["ICT_SERVICES"],
      councils: ["ALL"],
      min_employees: 0,
    },
  },
];

describe("generateApplicableChecklist", () => {
  it("generates retail checklist for Harare retailer without EMA or PRAZ", () => {
    const result = generateApplicableChecklist(
      {
        sector: "RETAIL",
        cityCouncil: "Harare",
        employeeCount: 8,
        annualTurnoverUsd: 35000,
      },
      SAMPLE_LICENSES
    );

    expect(result.map((l) => l.code)).toEqual(["ZIMRA_ITF263", "HARARE_SHOP"]);
  });

  it("includes EMA and council permits for a Bulawayo manufacturer", () => {
    const result = generateApplicableChecklist(
      {
        sector: "MANUFACTURING",
        cityCouncil: "Bulawayo",
        employeeCount: 12,
        annualTurnoverUsd: 120000,
      },
      SAMPLE_LICENSES
    );

    expect(result.map((l) => l.code)).toEqual(["ZIMRA_ITF263", "EMA_PERMIT"]);
  });

  it("includes POTRAZ Data Controller and PRAZ for ICT Services", () => {
    const result = generateApplicableChecklist(
      {
        sector: "ICT_SERVICES",
        cityCouncil: "Harare",
        employeeCount: 4,
        annualTurnoverUsd: 40000,
      },
      SAMPLE_LICENSES
    );

    expect(result.map((l) => l.code)).toEqual([
      "ZIMRA_ITF263",
      "PRAZ_REG",
      "POTRAZ_DATA_CONTROLLER",
    ]);
  });
});
