import rawProfile from '../../content/about/profile.json';
import { resolveProfileFacts } from '~/core/profile';
import type { ResolvedProfileData } from '~/features/about/types';

// No publication or introduction imports: the home page only needs identity data.
export const profile: ResolvedProfileData = {
  ...rawProfile,
  ...resolveProfileFacts(rawProfile.facts),
};
