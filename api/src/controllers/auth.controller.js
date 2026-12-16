import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { signAuthToken } from '../middleware/auth.js';
import { AppError, unauthorized } from '../utils/errors.js';

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(6).max(128),
  role: z.enum(['citizen', 'authority']).optional().default('citizen'),
});

export const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

export async function register(req, res, next) {
  try {
    const { name, email, password, role } = req.body;
    const existing = await User.findOne({ email });
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, passwordHash, role });
    const token = signAuthToken(user);

    return res.status(201).json({
      user: user.toPublicJSON(),
      token,
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) {
      throw unauthorized(
        'No account is registered with this email. Please create an account first.',
        'ACCOUNT_NOT_FOUND'
      );
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      throw unauthorized('Incorrect password. Please check your password and try again.', 'INVALID_CREDENTIALS');
    }

    const token = signAuthToken(user);
    return res.json({
      user: user.toPublicJSON(),
      token,
    });
  } catch (err) {
    return next(err);
  }
}

export async function me(req, res, next) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      throw unauthorized('User account no longer exists');
    }
    return res.json({ user: user.toPublicJSON() });
  } catch (err) {
    return next(err);
  }
}
