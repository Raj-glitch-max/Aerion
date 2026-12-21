/** §14.8 legal documents from content/legal.json, with their URL, clause ids and numbers. */
import legal from '../../content/legal.json' with { type: 'json' };

export const UPDATED = legal.UPDATED;
export const VERSION = legal.VERSION;

export const LEGAL_PATH: Record<string, string> = {
  privacy: '/privacy',
  terms: '/terms',
  refund: '/refund-policy',
  grievance: '/grievance',
};

export const DOCS = legal.DOCS.map((d) => {
  const path = LEGAL_PATH[d.key];
  if (!path) throw new Error(`no path for legal doc ${d.key}`);
  return {
    ...d,
    path,
    sections: d.sections.map((s, i) => ({
      ...s,
      n: String(i + 1).padStart(2, '0'),
      id: `${d.key}-${i + 1}`,
      subs: ('subs' in s && s.subs ? s.subs : []).map((u, j) => ({
        ...u,
        n: `${i + 1}.${j + 1}`,
      })),
    })),
  };
});
export type LegalDoc = (typeof DOCS)[number];
export const docByKey = (k: string): LegalDoc => {
  const d = DOCS.find((x) => x.key === k);
  if (!d) throw new Error(`unknown legal doc ${k}`);
  return d;
};
