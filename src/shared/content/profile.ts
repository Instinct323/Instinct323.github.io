import rawProfile from '../../../content/about/profile.json';
import { assertString } from '../validation';
import { trimProfileFacts, type ProfileFact } from './normalize';

export interface ProfileLink {
  key: string;
  value: string;
}

export interface ProfileData {
  facts: ProfileFact[];
  email?: string;
  website?: string;
  links?: ProfileLink[];
}

export interface ResolvedProfileData extends ProfileData {
  name: string;
  location: string;
  organization: string;
}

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

// No publication or introduction imports: the home page only needs identity data.
export const profile: ResolvedProfileData = {
  ...rawProfile,
  ...resolveProfileFacts(rawProfile.facts),
};
