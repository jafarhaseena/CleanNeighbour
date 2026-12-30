import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export type DbUser = typeof users.$inferSelect;

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: DbUser;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ ok: false, error: 'Unauthorized: Please sign in first.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ ok: false, error: 'Unauthorized: Empty token.' });
    return;
  }

  try {
    req.user = await adminAuth.verifyIdToken(token);
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ ok: false, error: 'Unauthorized: Invalid or expired session.' });
    return;
  }

  try {
    const email = (req.user.email ?? '').toLowerCase();
    const existing = await db.select().from(users).where(eq(users.uid, req.user.uid)).limit(1);
    if (existing[0]) {
      req.dbUser = existing[0];
      next();
      return;
    }

    // First-time sign-in atomic upsert
    const defaultName =
      typeof req.user.name === 'string' && req.user.name.trim().length >= 2
        ? req.user.name.trim()
        : email.split('@')[0] || 'CleanNeighbour User';

    const inserted = await db
      .insert(users)
      .values({
        uid: req.user.uid,
        fullName: defaultName,
        email,
        role: 'resident',
        area: 'Pampaimadu',
        accountStatus: 'Active',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, updatedAt: new Date() },
      })
      .returning();
    req.dbUser = inserted[0];
    next();
  } catch (error) {
    console.error('Database user sync failed:', error);
    res.status(500).json({ ok: false, error: 'Database query failed. Please try again later.' });
  }
};

export const requireRole = (role: 'resident' | 'admin') => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.dbUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized: Please sign in first.' });
      return;
    }
    if (req.dbUser.accountStatus !== 'Active') {
      res.status(403).json({ ok: false, error: 'Your account is currently inactive.' });
      return;
    }
    if (req.dbUser.role !== role) {
      res.status(403).json({
        ok: false,
        error:
          role === 'admin'
            ? 'Administrator access required.'
            : 'Please sign in using a resident account.',
      });
      return;
    }
    next();
  };
};
