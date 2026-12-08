/** LinkedIn "Add to profile" (Licenças e certificados) and share links. Pure. */
export function linkedinAddCertificate(c: { journeyTitle: string; issuedAt: string; url: string; token: string }) {
  const d = new Date(c.issuedAt);
  const q = new URLSearchParams({
    startTask: "CERTIFICATION_NAME",
    name: `Progresso verificado: ${c.journeyTitle}`.slice(0, 120),
    organizationName: "MYRYRA",
    issueYear: String(d.getUTCFullYear()),
    issueMonth: String(d.getUTCMonth() + 1),
    certUrl: c.url,
    certId: c.token.slice(0, 12).toUpperCase(),
  });
  return `https://www.linkedin.com/profile/add?${q.toString()}`;
}

export function linkedinShare(url: string) {
  return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
}
