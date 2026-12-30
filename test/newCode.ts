import { randomUUID } from 'node:crypto';
import { inviteCodeFrom } from '../src/model/inviteCode';

// A fresh invite code for tests that do not care which one.
export const newCode = () => inviteCodeFrom(randomUUID());
