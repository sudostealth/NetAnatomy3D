import pkg from '../../package.json';

export const PROJECT_CONFIG = {
  name: 'NetAnatomy 3D',
  author: 'sudostealth',
  githubProfileUrl: 'https://github.com/sudostealth',
  githubRepoUrl: 'https://github.com/sudostealth/netanatomy-3d',
  feedbackUrl: 'https://github.com/sudostealth/netanatomy-3d/issues',
  licenseName: 'MIT License',
  version: pkg.version,
} as const;
