import { assertString } from '~/core/validation/assert';
import { trimProfileFacts, type ProfileFact } from '~/core/content/normalize';

function requireProfileFactValue(facts: ProfileFact[], id: 'name' | 'organization' | 'location'): string {
  const fact = facts.find((item) => item.id === id);
  if (!fact) {
    throw new Error(`Missing required profile fact: ${id}`);
  }

  return assertString(fact.value, id);
}

export function resolveProfileFacts(rawFacts: ProfileFact[]) {
  const facts = trimProfileFacts(rawFacts);
  return {
    facts,
    name: requireProfileFactValue(facts, 'name'),
    organization: requireProfileFactValue(facts, 'organization'),
    location: requireProfileFactValue(facts, 'location'),
  };
}
