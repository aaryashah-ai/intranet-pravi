/** Company addresses. A new one is at the company's domain; the backend checks the same. */
const simple = (word: string) => word.normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** firstname.lastname@ the domain, with a number when somebody has that already. "" while there is no name. */
export function suggestedEmail(name: string, domain: string, taken: string[]) {
  const words = name.split(/\s+/).map(simple).filter(Boolean);
  if (!words.length || !domain) return "";
  const base = words.length > 1 ? `${words[0]}.${words[words.length - 1]}` : words[0];
  let email = `${base}@${domain}`;
  for (let number = 2; taken.includes(email); number++) email = `${base}${number}@${domain}`;
  return email;
}

/** Why the address cannot be used, or "". */
export function companyEmailProblem(email: string, domain: string) {
  const [local, at, ...rest] = email.trim().toLowerCase().split("@");
  if (at === domain && !rest.length && /^[a-z0-9]+([._-][a-z0-9]+)*$/.test(local)) return "";
  return `End it with @${domain}, with letters, numbers and dots before it.`;
}
