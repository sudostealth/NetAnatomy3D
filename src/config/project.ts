import pkg from '../../package.json';
import { SITE_PROFILE } from '../data/site';

export const PROJECT_CONFIG = {
  name: 'NetAnatomy 3D',
  author: SITE_PROFILE.githubUser,
  githubProfileUrl: SITE_PROFILE.profileUrl,
  githubRepoUrl: SITE_PROFILE.repoUrl,
  feedbackUrl: SITE_PROFILE.issuesUrl,
  licenseName: 'MIT License',
  version: pkg.version,
} as const;
