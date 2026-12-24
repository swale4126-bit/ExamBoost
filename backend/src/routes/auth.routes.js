import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { signToken } from '../utils/jwt.js';
import { authenticate } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { updateDailyStreak } from '../services/gamification.service.js';

const router = Router();

const registerSchema = z
  .object({
    firstName: z.string().trim().min(1).max(60).optional(),
    lastName: z.string().trim().min(1).max(60).optional(),
    fullName: z.string().trim().min(2).max(120).optional(),
    sex: z.enum(['Male', 'Female', 'MALE', 'FEMALE']).optional(),
    phoneNumber: z.string().trim().min(7).max(25).optional(),
    email: z.string().trim().email().optional().or(z.literal('')),
    password: z.string().min(6).max(100),
    universityId: z.string().optional(),
    departmentId: z.string().optional(),
    academicYearId: z.string().optional(),
  })
  .refine(
    (d) => (d.firstName && d.lastName && d.sex && d.phoneNumber) || (d.fullName && d.email),
    {
      message: 'First name, last name, sex, phone number, and password are required',
    }
  );

const loginSchema = z
  .object({
    identifier: z.string().trim().min(1).optional(),
    name: z.string().trim().min(1).optional(),
    username: z.string().trim().min(1).optional(),
    email: z.string().trim().min(1).optional(),
    phoneNumber: z.string().trim().min(1).optional(),
    password: z.string().min(1),
  })
  .refine((d) => d.identifier || d.name || d.username || d.email || d.phoneNumber, {
    message: 'Name or username is required',
  });

function normalizePhone(raw) {
  return raw.replace(/[\s\-()]/g, '');
}

router.get('/academic-context', async (_req, res, next) => {
  try {
    const [universities, academicYears] = await Promise.all([
      prisma.university.findMany({
        include: { departments: { orderBy: { name: 'asc' } } },
        orderBy: { name: 'asc' },
      }),
      prisma.academicYear.findMany({
        include: { semesters: { orderBy: { number: 'asc' } } },
        orderBy: { startYear: 'desc' },
      }),
    ]);
    res.json({ universities, academicYears });
  } catch (err) {
    next(err);
  }
});

router.post('/register', async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const email = data.email ? data.email.toLowerCase().trim() : null;
    const phoneNumber = data.phoneNumber ? normalizePhone(data.phoneNumber) : null;
    const firstName = data.firstName || null;
    const lastName = data.lastName || null;
    const fullName =
      firstName && lastName ? `${firstName} ${lastName}`.trim() : (data.fullName || '').trim();
    const sex = data.sex ? (data.sex.toUpperCase() === 'FEMALE' ? 'Female' : 'Male') : null;

    if (phoneNumber) {
      const existingPhone = await prisma.user.findUnique({ where: { phoneNumber } });
      if (existingPhone) {
        throw new AppError('An account with this phone number already exists', 409);
      }
    }
    if (email) {
      const existingEmail = await prisma.user.findUnique({ where: { email } });
      if (existingEmail) {
        throw new AppError('An account with this email already exists', 409);
      }
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const user = await prisma.user.create({
      data: {
        fullName,
        firstName,
        lastName,
        sex,
        phoneNumber,
        email,
        passwordHash,
        role: 'STUDENT',
        universityId: data.universityId || null,
        departmentId: data.departmentId || null,
        academicYearId: data.academicYearId || null,
      },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        sex: true,
        phoneNumber: true,
        email: true,
        role: true,
        xp: true,
        level: true,
        currentStreak: true,
        longestStreak: true,
      },
    });

    const token = signToken({ userId: user.id, role: user.role });
    await prisma.loginHistory.create({
      data: {
        userId: user.id,
        eventType: 'REGISTER',
        ipAddress: req.ip?.slice(0, 64) || null,
        userAgent: req.get('user-agent')?.slice(0, 250) || null,
      },
    });
    res.status(201).json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const rawId = (data.identifier || data.name || data.username || data.email || data.phoneNumber || '').trim();

    let candidates = [];
    if (rawId.includes('@')) {
      const byEmail = await prisma.user.findUnique({ where: { email: rawId.toLowerCase() } });
      if (byEmail) candidates.push(byEmail);
    } else {
      const byUsername = await prisma.user.findFirst({
        where: { username: { equals: rawId, mode: 'insensitive' } },
      });
      if (byUsername) candidates.push(byUsername);

      if (candidates.length === 0) {
        const byName = await prisma.user.findMany({
          where: { fullName: { equals: rawId.replace(/\s+/g, ' '), mode: 'insensitive' } },
        });
        candidates.push(...byName);
      }

      if (candidates.length === 0 && /^[+\d\s\-()]{7,}$/.test(rawId)) {
        const byPhone = await prisma.user.findUnique({
          where: { phoneNumber: normalizePhone(rawId) },
        });
        if (byPhone) candidates.push(byPhone);
      }
    }

    let user = null;
    for (const candidate of candidates) {
      if (!candidate.isActive) continue;
      const valid = await bcrypt.compare(data.password, candidate.passwordHash);
      if (valid) {
        user = candidate;
        break;
      }
    }

    if (!user) {
      throw new AppError('Invalid name/username or password', 401);
    }

    if (user.role === 'STUDENT') {
      await updateDailyStreak(user.id);
    } else {
      await prisma.user.update({ where: { id: user.id }, data: { lastActiveDate: new Date() } });
    }

    await prisma.loginHistory.create({
      data: {
        userId: user.id,
        eventType: 'LOGIN',
        ipAddress: req.ip?.slice(0, 64) || null,
        userAgent: req.get('user-agent')?.slice(0, 250) || null,
      },
    });

    const refreshed = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        sex: true,
        phoneNumber: true,
        email: true,
        role: true,
        xp: true,
        level: true,
        currentStreak: true,
        longestStreak: true,
        universityId: true,
        departmentId: true,
        academicYearId: true,
      },
    });

    const token = signToken({ userId: refreshed.id, role: refreshed.role });
    res.json({ token, user: refreshed });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        sex: true,
        phoneNumber: true,
        email: true,
        role: true,
        xp: true,
        level: true,
        currentStreak: true,
        longestStreak: true,
        university: { select: { id: true, name: true, code: true } },
        department: { select: { id: true, name: true, code: true } },
        academicYear: { select: { id: true, name: true } },
      },
    });
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

export default router;
