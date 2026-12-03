import { PrismaClient, Sector, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding Zimbabwean SME Regulatory Compliance database...");

  // 1. Exchange Rate (USD -> ZiG)
  const existingRate = await prisma.exchangeRate.findFirst();
  if (!existingRate) {
    await prisma.exchangeRate.create({
      data: {
        fromCurrency: "USD",
        toCurrency: "ZIG",
        rate: 26.5,
      },
    });
  }

  // 2. Regulatory Agencies
  const agenciesData = [
    {
      code: "ZIMRA",
      name: "Zimbabwe Revenue Authority",
      description: "Tax assessment, VAT, PAYE, and ITF263 Tax Clearance Certificates.",
    },
    {
      code: "NSSA",
      name: "National Social Security Authority",
      description: "Employee pension contributions and Workers' Compensation Insurance Fund.",
    },
    {
      code: "EMA",
      name: "Environmental Management Agency",
      description: "Environmental Impact Assessments, effluent, and waste management permits.",
    },
    {
      code: "PRAZ",
      name: "Procurement Regulatory Authority of Zimbabwe",
      description: "Mandatory supplier registration for public and government tenders.",
    },
    {
      code: "NEC",
      name: "National Employment Councils",
      description: "Industry-specific labor, wage, and employment compliance certificates.",
    },
    {
      code: "COUNCIL",
      name: "Local City & Town Councils",
      description: "Municipal shop licenses, operating permits, health certificates, and fire safety clearances.",
    },
    {
      code: "POTRAZ",
      name: "Postal and Telecommunications Regulatory Authority of Zimbabwe",
      description: "Data Controller licensing (Cyber and Data Protection Act) and telecoms/ISP regulation.",
    },
    {
      code: "CIPZ",
      name: "Companies and Intellectual Property Zimbabwe",
      description: "Corporate annual returns, CR5/CR6/CR14 filings, and entity good standing.",
    },
  ];

  const agencyMap: Record<string, string> = {};
  for (const ag of agenciesData) {
    const record = await prisma.agency.upsert({
      where: { code: ag.code },
      update: { name: ag.name, description: ag.description },
      create: ag,
    });
    agencyMap[ag.code] = record.id;
  }

  // 3. License Types & Dynamic JSON Fee Rules
  const licenseDefinitions = [
    {
      agencyCode: "ZIMRA",
      code: "ZIMRA_ITF263",
      name: "ZIMRA Tax Clearance Certificate (ITF263)",
      description: "Confirms up-to-date tax filings; required for tenders and avoiding 30% withholding tax.",
      renewalFrequencyDays: 90,
      applicabilityRules: { sectors: ["ALL"], councils: ["ALL"], min_employees: 0 },
      requiredDocuments: [
        "Certificate of Incorporation (CR14 / CR6)",
        "Up-to-date QPD / Income Tax Returns",
        "VAT / PAYE Return Confirmations",
      ],
      feeRule: {
        statutoryInstrumentRef: "SI 2026-10 (ZIMRA)",
        currency: "USD" as const,
        formulaConfig: { type: "flat", base_fee: 0 },
        latePenaltyConfig: { grace_days: 0, mode: "flat_late_fee", flat_fee: 50 },
      },
    },
    {
      agencyCode: "NSSA",
      code: "NSSA_CLEARANCE",
      name: "NSSA Social Security & WCIF Clearance",
      description: "Monthly pension & workers' compensation compliance certificate.",
      renewalFrequencyDays: 30,
      applicabilityRules: { sectors: ["ALL"], councils: ["ALL"], min_employees: 1 },
      requiredDocuments: [
        "P4A Monthly Return Schedule",
        "Proof of NSSA Remittance",
      ],
      feeRule: {
        statutoryInstrumentRef: "SI 2025-184 (NSSA)",
        currency: "USD" as const,
        formulaConfig: { type: "per_employee", base_fee: 20, per_employee_fee: 12 },
        latePenaltyConfig: {
          grace_days: 10,
          mode: "monthly_multiplier",
          rate_per_month: 0.1,
          max_penalty_cap: 0.5,
        },
      },
    },
    {
      agencyCode: "COUNCIL",
      code: "COUNCIL_SHOP_LICENSE",
      name: "Municipal Shop & Operating License",
      description: "Annual local authority trading/operating permit, health, and fire inspection clearance.",
      renewalFrequencyDays: 365,
      applicabilityRules: {
        sectors: ["ALL"],
        councils: ["ALL"],
        min_employees: 0,
      },
      requiredDocuments: [
        "Lease Agreement or Title Deed",
        "Fire Department Clearance",
        "Health Inspection Certificate",
      ],
      feeRule: {
        statutoryInstrumentRef: "Council By-Laws 2026",
        currency: "USD" as const,
        formulaConfig: {
          type: "tiered",
          tiers: [
            { max_employees: 5, fee: 120 },
            { max_employees: 20, fee: 250 },
            { max_employees: null, fee: 500 },
          ],
        },
        latePenaltyConfig: {
          grace_days: 14,
          mode: "monthly_multiplier",
          rate_per_month: 0.15,
          max_penalty_cap: 1.0,
        },
      },
    },
    {
      agencyCode: "PRAZ",
      code: "PRAZ_SUPPLIER_REG",
      name: "PRAZ Public Procurement Registration",
      description: "Annual registration required to bid for Zimbabwean government and parastatal tenders.",
      renewalFrequencyDays: 365,
      applicabilityRules: {
        sectors: ["CONSTRUCTION", "ICT_SERVICES", "MANUFACTURING"],
        councils: ["ALL"],
        min_employees: 1,
      },
      requiredDocuments: [
        "Valid ZIMRA ITF263",
        "Company Profile & CR6/CR14",
        "PRAZ Category Payment Receipt",
      ],
      feeRule: {
        statutoryInstrumentRef: "SI 2026-05 (PPDPA)",
        currency: "USD" as const,
        formulaConfig: { type: "flat", base_fee: 150 },
        latePenaltyConfig: { grace_days: 0, mode: "none" },
      },
    },
    {
      agencyCode: "POTRAZ",
      code: "POTRAZ_DATA_CONTROLLER",
      name: "POTRAZ Data Controller Licence (Form DP1)",
      description: "Mandatory annual Data Protection Authority registration under Cyber & Data Protection Act [Cap 12:07] for ICT firms handling 50+ personal records.",
      renewalFrequencyDays: 365,
      applicabilityRules: {
        sectors: ["ICT_SERVICES"],
        councils: ["ALL"],
        min_employees: 0,
      },
      requiredDocuments: [
        "Completed Form DP1 Application",
        "Certified Data Protection Officer (DPO) Appointment",
        "Privacy Policy & Records of Processing Activities (ROPA)",
      ],
      feeRule: {
        statutoryInstrumentRef: "SI 155 of 2024 (POTRAZ)",
        currency: "USD" as const,
        formulaConfig: {
          type: "tiered",
          tiers: [
            { max_employees: 10, fee: 50 },
            { max_employees: 50, fee: 150 },
            { max_employees: null, fee: 300 },
          ],
        },
        latePenaltyConfig: {
          grace_days: 14,
          mode: "monthly_multiplier",
          rate_per_month: 0.1,
          max_penalty_cap: 0.5,
        },
      },
    },
    {
      agencyCode: "CIPZ",
      code: "CIPZ_ANNUAL_RETURN",
      name: "CIPZ Company Annual Return",
      description: "Annual statutory corporate filing to maintain active Private Limited or PBC status.",
      renewalFrequencyDays: 365,
      applicabilityRules: {
        sectors: ["ALL"],
        councils: ["ALL"],
        min_employees: 0,
      },
      requiredDocuments: [
        "Certificate of Incorporation",
        "Updated CR5 / CR6 / CR14 Director & Address Schedule",
      ],
      feeRule: {
        statutoryInstrumentRef: "Companies & Other Business Entities Act [Cap 24:31]",
        currency: "USD" as const,
        formulaConfig: { type: "flat", base_fee: 40 },
        latePenaltyConfig: { grace_days: 30, mode: "flat_late_fee", flat_fee: 25 },
      },
    },
    {
      agencyCode: "EMA",
      code: "EMA_ENV_PERMIT",
      name: "EMA Environmental & Effluent Permit",
      description: "Mandatory environmental compliance license for manufacturing, food processing, and construction.",
      renewalFrequencyDays: 365,
      applicabilityRules: {
        sectors: ["MANUFACTURING", "CONSTRUCTION"],
        councils: ["ALL"],
        min_employees: 5,
      },
      requiredDocuments: [
        "Environmental Management Plan",
        "Waste Disposal Contract / Manifest",
        "Previous Year EMA Inspection Report",
      ],
      feeRule: {
        statutoryInstrumentRef: "SI 2025-210 (EMA)",
        currency: "USD" as const,
        formulaConfig: {
          type: "tiered",
          tiers: [
            { max_employees: 15, fee: 200 },
            { max_employees: 50, fee: 450 },
            { max_employees: null, fee: 900 },
          ],
        },
        latePenaltyConfig: {
          grace_days: 7,
          mode: "monthly_multiplier",
          rate_per_month: 0.2,
          max_penalty_cap: 1.0,
        },
      },
    },
    {
      agencyCode: "NEC",
      code: "NEC_LABOR_CERT",
      name: "NEC Sectoral Labor Compliance",
      description: "Industry-specific National Employment Council dues and wage compliance.",
      renewalFrequencyDays: 30,
      applicabilityRules: {
        sectors: ["RETAIL", "MANUFACTURING", "CONSTRUCTION"],
        councils: ["ALL"],
        min_employees: 1,
      },
      requiredDocuments: [
        "Monthly Payroll Summary",
        "NEC Levy Remittance Proof",
      ],
      feeRule: {
        statutoryInstrumentRef: "SI 2026-22 (NEC)",
        currency: "USD" as const,
        formulaConfig: { type: "per_employee", base_fee: 10, per_employee_fee: 4 },
        latePenaltyConfig: {
          grace_days: 5,
          mode: "monthly_multiplier",
          rate_per_month: 0.1,
          max_penalty_cap: 0.5,
        },
      },
    },
  ];

  const licenseMap: Record<string, string> = {};
  for (const def of licenseDefinitions) {
    const license = await prisma.licenseType.upsert({
      where: { code: def.code },
      update: {
        name: def.name,
        description: def.description,
        renewalFrequencyDays: def.renewalFrequencyDays,
        applicabilityRules: def.applicabilityRules,
        requiredDocuments: def.requiredDocuments,
      },
      create: {
        agencyId: agencyMap[def.agencyCode],
        code: def.code,
        name: def.name,
        description: def.description,
        renewalFrequencyDays: def.renewalFrequencyDays,
        applicabilityRules: def.applicabilityRules,
        requiredDocuments: def.requiredDocuments,
      },
    });
    licenseMap[def.code] = license.id;

    const existingRule = await prisma.feeRule.findFirst({
      where: { licenseTypeId: license.id, isActive: true },
    });
    if (!existingRule) {
      await prisma.feeRule.create({
        data: {
          licenseTypeId: license.id,
          statutoryInstrumentRef: def.feeRule.statutoryInstrumentRef,
          effectiveFrom: new Date("2026-01-01T00:00:00Z"),
          currency: def.feeRule.currency,
          formulaConfig: def.feeRule.formulaConfig,
          latePenaltyConfig: def.feeRule.latePenaltyConfig,
          isActive: true,
        },
      });
    }
  }

  // 4. Demo Accounts (Admin & SME Owner)
  const adminPasswordHash = await bcrypt.hash("Admin123!", 12);
  await prisma.user.upsert({
    where: { email: "admin@compliance.co.zw" },
    update: {},
    create: {
      email: "admin@compliance.co.zw",
      name: "Regulatory Admin",
      passwordHash: adminPasswordHash,
      role: UserRole.ADMIN,
    },
  });

  const smePasswordHash = await bcrypt.hash("DemoSme123!", 12);
  const demoOwner = await prisma.user.upsert({
    where: { email: "owner@hararehardware.co.zw" },
    update: {},
    create: {
      email: "owner@hararehardware.co.zw",
      name: "Tendai Moyo",
      passwordHash: smePasswordHash,
      role: UserRole.SME_OWNER,
    },
  });

  const existingOrg = await prisma.organization.findFirst({
    where: { ownerId: demoOwner.id },
  });

  if (!existingOrg) {
    const org = await prisma.organization.create({
      data: {
        ownerId: demoOwner.id,
        name: "Harare Hardware & Builders Supply (Pvt) Ltd",
        sector: Sector.RETAIL,
        cityCouncil: "Harare",
        employeeCount: 12,
        annualTurnoverUsd: 85000,
        whatsappNumber: "+263771234567",
        onboardingCompleted: true,
      },
    });

    const now = new Date();
    const in10Days = new Date(now.getTime() + 10 * 86400000);
    const in60Days = new Date(now.getTime() + 60 * 86400000);
    const ago15Days = new Date(now.getTime() - 15 * 86400000);

    await prisma.organizationLicense.createMany({
      data: [
        {
          organizationId: org.id,
          licenseTypeId: licenseMap["ZIMRA_ITF263"],
          status: "EXPIRING_SOON",
          expiresAt: in10Days,
          calculatedFeeUsd: 0,
          calculatedFeeZig: 0,
        },
        {
          organizationId: org.id,
          licenseTypeId: licenseMap["COUNCIL_SHOP_LICENSE"],
          status: "COMPLIANT",
          expiresAt: in60Days,
          calculatedFeeUsd: 250,
          calculatedFeeZig: 6625,
        },
        {
          organizationId: org.id,
          licenseTypeId: licenseMap["NSSA_CLEARANCE"],
          status: "EXPIRED",
          expiresAt: ago15Days,
          calculatedFeeUsd: 164,
          calculatedFeeZig: 4346,
        },
        {
          organizationId: org.id,
          licenseTypeId: licenseMap["NEC_LABOR_CERT"],
          status: "PENDING_SETUP",
          calculatedFeeUsd: 58,
          calculatedFeeZig: 1537,
        },
      ],
    });
  }

  console.log("Seed completed successfully.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
