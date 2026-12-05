import { query } from '../internal/db';
import { comparePassword, generateToken, requireAuthUser } from '../internal/auth';
import { logAuditEvent } from '../internal/audit';
import { AuthSession, UserProfile } from '../types';

export class AuthService {
  static async login(email: string, password: string): Promise<AuthSession> {
    if (!email || !password) {
      throw new Error('Email and password required');
    }

    const userRes = await query<{
      id: string;
      email: string;
      password_hash: string;
      full_name: string;
      role: string;
      hospital_id: string | null;
      badge_number: string | null;
      avatar_initials: string;
      is_active: boolean;
      created_at: Date;
    }>('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [email.trim()]);

    if (userRes.rows.length === 0) {
      throw new Error('Invalid email or password');
    }

    const user = userRes.rows[0];
    const match = await comparePassword(password, user.password_hash);
    if (!match) {
      throw new Error('Invalid email or password');
    }

    let hospitalName = '';
    if (user.hospital_id) {
      const hospRes = await query<{ name: string }>('SELECT name FROM hospitals WHERE id = $1', [user.hospital_id]);
      hospitalName = hospRes.rows[0]?.name || '';
    }

    const token = generateToken(user);

    await logAuditEvent({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'USER_LOGIN',
      entityType: 'USER',
      entityId: user.id,
      details: { email: user.email, role: user.role },
    });

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        hospitalId: user.hospital_id || '',
        hospitalName,
        badgeNumber: user.badge_number || '',
        avatarInitials: user.avatar_initials,
        isActive: user.is_active,
        createdAt: new Date(user.created_at).toISOString(),
      },
    };
  }

  static async switchPersona(role: string): Promise<AuthSession> {
    const validRoles = ['coordinator', 'hospital_staff', 'paramedic', 'auditor'];
    if (!validRoles.includes(role)) {
      throw new Error(`Invalid role. Must be one of: ${validRoles.join(', ')}`);
    }

    const userRes = await query<{
      id: string;
      email: string;
      full_name: string;
      role: string;
      hospital_id: string | null;
      badge_number: string | null;
      avatar_initials: string;
      is_active: boolean;
      created_at: Date;
    }>('SELECT * FROM users WHERE role = $1 ORDER BY created_at ASC LIMIT 1', [role]);

    if (userRes.rows.length === 0) {
      throw new Error(`No user found for role ${role}`);
    }

    const user = userRes.rows[0];
    let hospitalName = '';
    if (user.hospital_id) {
      const hospRes = await query<{ name: string }>('SELECT name FROM hospitals WHERE id = $1', [user.hospital_id]);
      hospitalName = hospRes.rows[0]?.name || '';
    }

    const token = generateToken(user);

    await logAuditEvent({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'PERSONA_SWITCHED',
      entityType: 'USER',
      entityId: user.id,
      details: { switchedTo: role, email: user.email },
    });

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        hospitalId: user.hospital_id || '',
        hospitalName,
        badgeNumber: user.badge_number || '',
        avatarInitials: user.avatar_initials,
        isActive: user.is_active,
        createdAt: new Date(user.created_at).toISOString(),
      },
    };
  }

  static async loginHospital(hospitalId: string): Promise<AuthSession> {
    if (!hospitalId) {
      throw new Error('hospitalId is required');
    }

    type UserDbRow = {
      id: string;
      email: string;
      full_name: string;
      role: string;
      hospital_id: string | null;
      badge_number: string | null;
      avatar_initials: string;
      is_active: boolean;
      created_at: Date;
    };

    const userRes = await query<UserDbRow>('SELECT * FROM users WHERE hospital_id = $1 LIMIT 1', [hospitalId]);

    let user: UserDbRow | undefined = userRes.rows[0];

    const hospRes = await query<{ id: string; name: string }>('SELECT id, name FROM hospitals WHERE id = $1', [hospitalId]);
    if (hospRes.rows.length === 0) {
      throw new Error(`Hospital ${hospitalId} not found`);
    }
    const hospName = hospRes.rows[0].name;

    // Fallback to generic facility operator if specific hospital wasn't assigned a dedicated user row
    if (!user) {
      const fallbackRes = await query<UserDbRow>(
        "SELECT * FROM users WHERE role = 'hospital_staff' ORDER BY created_at ASC LIMIT 1"
      );
      if (fallbackRes.rows.length === 0) {
        throw new Error(`No staff user configured for facility ${hospitalId}`);
      }
      user = { ...fallbackRes.rows[0], hospital_id: hospitalId };
    }

    const token = generateToken({
      ...user,
      hospital_id: hospitalId,
    });

    await logAuditEvent({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'HOSPITAL_OPERATOR_LOGIN',
      entityType: 'HOSPITAL',
      entityId: hospitalId,
      details: { hospitalName: hospName, staffEmail: user.email },
    });

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        hospitalId,
        hospitalName: hospName,
        badgeNumber: user.badge_number || '',
        avatarInitials: user.avatar_initials,
        isActive: user.is_active,
        createdAt: new Date(user.created_at).toISOString(),
      },
    };
  }

  static async getCurrentUser(): Promise<UserProfile> {
    const authUser = requireAuthUser();
    const userRes = await query<{
      id: string;
      email: string;
      full_name: string;
      role: string;
      hospital_id: string | null;
      badge_number: string | null;
      avatar_initials: string;
      is_active: boolean;
      created_at: Date;
    }>(
      'SELECT id, email, full_name, role, hospital_id, badge_number, avatar_initials, is_active, created_at FROM users WHERE id = $1',
      [authUser.id]
    );

    if (userRes.rows.length === 0) {
      throw new Error('User not found');
    }

    const user = userRes.rows[0];
    const effectiveHospId = authUser.hospitalId || user.hospital_id || '';
    let hospitalName = '';
    if (effectiveHospId) {
      const hospRes = await query<{ name: string }>('SELECT name FROM hospitals WHERE id = $1', [effectiveHospId]);
      hospitalName = hospRes.rows[0]?.name || '';
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      hospitalId: effectiveHospId,
      hospitalName,
      badgeNumber: user.badge_number || '',
      avatarInitials: user.avatar_initials,
      isActive: user.is_active,
      createdAt: new Date(user.created_at).toISOString(),
    };
  }

  static async listUsers(): Promise<UserProfile[]> {
    requireAuthUser();
    const result = await query<{
      id: string;
      email: string;
      full_name: string;
      role: string;
      hospital_id: string | null;
      hospital_name: string | null;
      badge_number: string | null;
      avatar_initials: string;
      is_active: boolean;
      created_at: Date;
    }>(`
      SELECT u.id, u.email, u.full_name, u.role, u.hospital_id, u.badge_number, u.avatar_initials, u.is_active, u.created_at,
             h.name as hospital_name
      FROM users u
      LEFT JOIN hospitals h ON u.hospital_id = h.id
      ORDER BY u.created_at ASC
    `);

    return result.rows.map((u) => ({
      id: u.id,
      email: u.email,
      fullName: u.full_name,
      role: u.role,
      hospitalId: u.hospital_id || '',
      hospitalName: u.hospital_name || '',
      badgeNumber: u.badge_number || '',
      avatarInitials: u.avatar_initials,
      isActive: u.is_active,
      createdAt: new Date(u.created_at).toISOString(),
    }));
  }

  static async listUsersJson(): Promise<string> {
    const users = await AuthService.listUsers();
    return JSON.stringify(users);
  }

  static async updateUserRole(userId: string, role: string, hospitalId: string): Promise<UserProfile> {
    const authUser = requireAuthUser(['coordinator', 'auditor']);
    const validRoles = ['coordinator', 'hospital_staff', 'paramedic', 'auditor'];
    if (role && !validRoles.includes(role)) {
      throw new Error('Invalid role');
    }

    const updateRes = await query<{
      id: string;
      email: string;
      full_name: string;
      role: string;
      hospital_id: string | null;
      badge_number: string | null;
      avatar_initials: string;
      is_active: boolean;
      created_at: Date;
    }>(
      `UPDATE users
       SET role = COALESCE($1, role),
           hospital_id = $2
       WHERE id = $3
       RETURNING id, email, full_name, role, hospital_id, badge_number, avatar_initials, is_active, created_at`,
      [role || null, hospitalId || null, userId]
    );

    if (updateRes.rows.length === 0) {
      throw new Error('User not found');
    }

    const u = updateRes.rows[0];
    await logAuditEvent({
      userId: authUser.id,
      userName: authUser.fullName,
      userRole: authUser.role,
      action: 'USER_ROLE_UPDATED',
      entityType: 'USER',
      entityId: userId,
      details: { newRole: u.role, targetUser: u.full_name },
    });

    return {
      id: u.id,
      email: u.email,
      fullName: u.full_name,
      role: u.role,
      hospitalId: u.hospital_id || '',
      hospitalName: '',
      badgeNumber: u.badge_number || '',
      avatarInitials: u.avatar_initials,
      isActive: u.is_active,
      createdAt: new Date(u.created_at).toISOString(),
    };
  }
}
