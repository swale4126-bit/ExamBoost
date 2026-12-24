import { verifyToken } from '../utils/jwt.js';
import prisma from '../lib/prisma.js';

export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7)
      : req.cookies?.exaboost_token;

    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const decoded = verifyToken(token);
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        xp: true,
        level: true,
        currentStreak: true,
        longestStreak: true,
        universityId: true,
        departmentId: true,
        academicYearId: true,
        isActive: true,
        lastActiveDate: true,
      },
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid or deactivated account' });
    }

    // Touch lastActiveDate at most once every 5 minutes without blocking response
    const now = Date.now();
    if (!user.lastActiveDate || now - new Date(user.lastActiveDate).getTime() > 5 * 60 * 1000) {
      prisma.user.update({ where: { id: user.id }, data: { lastActiveDate: new Date() } }).catch(() => {});
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions' });
    }
    next();
  };
}
