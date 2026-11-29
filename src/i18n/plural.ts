const UK_RULES = new Intl.PluralRules('uk');

/** Ukrainian noun form for a count: 1 урок, 2 уроки, 5 уроків (21 урок, 22 уроки, 11 уроків). Fractions take the "few" form. */
export function ukPlural(n: number, one: string, few: string, many: string): string {
  const forms: Partial<Record<Intl.LDMLPluralRule, string>> = { one, few, many, other: few };
  return forms[UK_RULES.select(n)] ?? many;
}

/** English noun form for a count: 1 lesson, 2 lessons. */
export function enPlural(n: number, one: string, other: string): string {
  return n === 1 ? one : other;
}
