import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SME Comply — Business Compliance Simplified",
    short_name: "SME Comply",
    description:
      "Business Compliance Simplified. Centralized Regulatory Compliance Tracker, Statutory Fee Calculator (USD/ZiG), And Document Vault For Zimbabwean SMEs.",
    start_url: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#065f46",
    icons: [
      {
        src: "/sme-comply-logo.png",
        sizes: "any",
        type: "image/png",
      },
    ],
  };
}
