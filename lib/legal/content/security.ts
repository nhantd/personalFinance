import type { LegalDocumentMeta } from "@/lib/legal/types";

export const SECURITY_DOCUMENT: LegalDocumentMeta = {
  slug: "security",
  label: "SECURITY",
  title: "Security.",
  description: "How Monae protects your data.",
  sections: [
    {
      id: "overview",
      title: "Overview",
      paragraphs: [
        "Monae is built privacy-first. Bank connections use FCA-regulated, read-only Open Banking. You sign in at your own bank, and Monae never sees or stores your bank password.",
        "This page summarizes the technical and operational measures we use to protect your data. For details on what we collect and how we use it, see our Privacy Policy.",
      ],
    },
    {
      id: "no-credentials",
      title: "Read-only Open Banking",
      paragraphs: [
        "Monae never asks for your bank login, password, PIN, or security questions. You approve access at your bank through the regulated Open Banking provider.",
        "Access is read-only: Monae cannot move money. You can disconnect a bank in Monae or at your bank at any time. Provider access tokens are encrypted at rest and are never sent to the browser.",
      ],
    },
    {
      id: "encryption",
      title: "Encryption",
      paragraphs: [
        "All traffic between your browser and Monae is encrypted in transit using HTTPS (TLS).",
        "Data stored in our database and file storage is encrypted at rest through our infrastructure providers.",
      ],
    },
    {
      id: "access-controls",
      title: "Access controls",
      paragraphs: [
        "Monae uses row-level security (RLS) on database tables so each user can only access their own records.",
        "Any previously uploaded statement files remain in private storage scoped to your account. Application access is restricted through authenticated API routes. Connected-bank access tokens are encrypted and never sent to the browser.",
        "We apply the principle of least privilege for internal access to production systems.",
      ],
    },
    {
      id: "authentication",
      title: "Authentication",
      paragraphs: [
        "Accounts are managed through Supabase Auth. You may sign in with email and password or optional Google OAuth.",
        "You are responsible for keeping your login credentials confidential and signing out on shared devices.",
      ],
    },
    {
      id: "deletion",
      title: "Data deletion",
      paragraphs: [
        "You can delete all your data — bank connections, synced transactions, previously uploaded statements, net worth entries, and chat history — with one click from Settings.",
        "Deletion is designed to remove your financial records from active systems. Residual copies in backups may persist briefly before being overwritten.",
      ],
    },
    {
      id: "ai-handling",
      title: "AI data handling",
      paragraphs: [
        "When you use AI features, only the data needed for that request is sent to Anthropic for processing. We never send bank credentials because we never collect them.",
        "AI outputs are generated from your connected and snapshot data and should be verified before you rely on them for important decisions.",
      ],
    },
    {
      id: "report",
      title: "Report a security issue",
      paragraphs: [
        "If you discover a security vulnerability or suspect unauthorized access to your account, contact us promptly at hello@monae.app with as much detail as possible.",
        "We investigate good-faith reports and will work to address confirmed issues. Please do not publicly disclose vulnerabilities before we have had a reasonable opportunity to respond.",
        "No method of transmission or storage is completely secure. While we take reasonable steps to protect your information, we cannot guarantee absolute security.",
      ],
    },
  ],
};
