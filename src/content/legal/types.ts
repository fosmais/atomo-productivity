export type LegalSection = { id: string; title: string; paragraphs: string[]; bullets?: string[] };
export type LegalDocument = {
  kind: "terms" | "privacy" | "refund";
  title: string;
  version: string;          // matches the published version label in myryra_privacy_document_versions
  effectiveLabel: string;
  summary: string[];        // plain-language highlights shown at the top
  sections: LegalSection[];
};

export const COMPANY = {
  legalName: "MYRYRA TECNOLOGIA LTDA",
  tradeName: "MYRYRA SYNC 1618",
  cnpj: "70.331.835/0001-00",
  email: "support@myryra.com",
  site: "www.myryra.com",
};
