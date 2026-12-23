import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: {
    id: number;
    uid: string;
    email: string;
    name: string;
    role: string;
  };
}

const INITIAL_ADMIN_EMAIL = (process.env['INITIAL_ADMIN_EMAIL'] || 'shreejithforai@gmail.com').toLowerCase();

export async function syncUserRecord(decoded: DecodedIdToken) {
  const email = (decoded.email ?? '').toLowerCase();
  const displayName = decoded.name || (email ? email.split('@')[0] : 'Student');
  const defaultRole = email && email === INITIAL_ADMIN_EMAIL ? 'admin' : 'student';

  const existing = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
  if (existing.length > 0) {
    const current = existing[0];
    if (defaultRole === 'admin' && current.role !== 'admin') {
      const [promoted] = await db
        .update(users)
        .set({ role: 'admin', email: email || current.email })
        .where(eq(users.id, current.id))
        .returning();
      return promoted;
    }
    return current;
  }

  const [created] = await db
    .insert(users)
    .values({
      uid: decoded.uid,
      email: email || `${decoded.uid}@local.user`,
      name: displayName,
      role: defaultRole,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email: email || `${decoded.uid}@local.user` },
    })
    .returning();
  return created;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in to access this feature.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is missing.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.dbUser = await syncUserRecord(decoded);
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Your session expired. Please sign in again.' });
  }
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  await requireAuth(req, res, () => {
    if (!req.dbUser || req.dbUser.role !== 'admin') {
      res.status(403).json({ error: 'Administrator privileges are required.' });
      return;
    }
    next();
  });
};
