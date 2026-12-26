import { describe, expect, it } from 'vitest';
import html from '../../index.html?raw';

const policy = new Map(
  (/Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? '').split(';').map((part) => part.trim()).filter(Boolean)
    .map((part) => { const [name, ...sources] = part.split(/\s+/); return [name, sources] as const; }),
);

describe('CSP', () => {
  it("ichki skript taqiqlangan, istalgan saytga ruxsat yo'q, yetishmagan qoidalar bor", () => {
    expect(policy.get('script-src')).not.toContain("'unsafe-inline'");
    expect(policy.get('script-src')).not.toContain("'unsafe-eval'");
    for (const [name, sources] of policy) expect(sources, name).not.toEqual(expect.arrayContaining(['https:']));
    expect(policy.get('base-uri')).toEqual(["'self'"]);
    expect(policy.get('form-action')).toEqual(["'self'"]);
    expect(policy.get('object-src')).toEqual(["'none'"]);
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)/);
  });
});
