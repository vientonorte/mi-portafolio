import { beforeEach } from 'vitest';
import { resetRateLimitMemory } from '../lib/antibot.js';

beforeEach(() => {
  resetRateLimitMemory();
});
