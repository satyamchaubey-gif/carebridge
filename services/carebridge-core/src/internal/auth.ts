import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { RequestContext } from 'graftcode-context';

const JWT_SECRET = process.env.JWT_SECRET || 'carebridge_secret_jwt_key_2026_super_secure';

export interface DecodedUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
  hospitalId: string | null;
  initials: string;
}

export function generateToken(user: {
  id: string;
  email: string;
  full_name?: string;
  fullName?: string;
  role: string;
  hospital_id?: string | null;
  hospitalId?: string | null;
  avatar_initials?: string;
  initials?: string;
}): string {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      fullName: user.full_name || user.fullName || 'Operator',
      role: user.role,
      hospitalId: user.hospital_id ?? user.hospitalId ?? null,
      initials: user.avatar_initials || user.initials || 'CB',
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function getHeaderIgnoreCase(name: string): string | null {
  const headers = RequestContext.current.getHeaders();
  const target = name.toLowerCase();
  for (const [key, val] of Object.entries(headers)) {
    if (key.toLowerCase() === target && typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return null;
}

export function requireAuthUser(allowedRoles?: string[]): DecodedUser {
  const authHeader = getHeaderIgnoreCase('authorization');
  if (!authHeader) {
    throw new Error('Authentication token required in Authorization header');
  }
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader;
  if (!token) {
    throw new Error('Authentication token required');
  }

  let decoded: DecodedUser;
  try {
    decoded = jwt.verify(token, JWT_SECRET) as DecodedUser;
  } catch {
    throw new Error('Invalid or expired authentication token');
  }

  if (allowedRoles && !allowedRoles.includes(decoded.role)) {
    throw new Error(`Access denied. Role '${decoded.role}' is not authorized. Required: [${allowedRoles.join(', ')}]`);
  }

  return decoded;
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
