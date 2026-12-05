import { Pool, QueryResult, QueryResultRow } from 'pg';
import bcrypt from 'bcryptjs';

const dbUrl = process.env.DATABASE_URL || '';
const needsSsl =
  process.env.DATABASE_SSL === 'true' ||
  (process.env.DATABASE_SSL !== 'false' &&
    (/render\.com|neon\.tech|supabase|amazonaws\.com|sslmode=require|ssl=true/i.test(dbUrl)));

const poolConfig = dbUrl
  ? {
      connectionString: dbUrl,
      ssl: needsSsl ? { rejectUnauthorized: false } : false,
    }
  : {
      host: process.env.PGHOST || '127.0.0.1',
      port: parseInt(process.env.PGPORT || '5433', 10),
      user: process.env.PGUSER || 'postgres',
      password: process.env.PGPASSWORD || undefined,
      database: process.env.PGDATABASE || 'carebridge',
    };

export const pool = new Pool({
  ...poolConfig,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

let initPromise: Promise<void> | null = null;

export async function ensureDbReady(): Promise<void> {
  if (!initPromise) {
    initPromise = initDbInternal().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  await ensureDbReady();
  return pool.query<T>(text, params);
}

async function initDbInternal(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`
      CREATE TABLE IF NOT EXISTS hospitals (
        id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        short_name VARCHAR(50) NOT NULL,
        area VARCHAR(255) NOT NULL,
        distance_km NUMERIC(5,2) NOT NULL DEFAULT 5.0,
        general_beds_total INT NOT NULL DEFAULT 50,
        general_beds_available INT NOT NULL DEFAULT 10,
        icu_beds_total INT NOT NULL DEFAULT 15,
        icu_beds_available INT NOT NULL DEFAULT 4,
        specialists_count INT NOT NULL DEFAULT 8,
        status VARCHAR(50) NOT NULL DEFAULT 'Available',
        color VARCHAR(30) NOT NULL DEFAULT '#9c4b60',
        coord_x NUMERIC(5,2) NOT NULL DEFAULT 0.0,
        coord_z NUMERIC(5,2) NOT NULL DEFAULT 0.0,
        tags TEXT[] NOT NULL DEFAULT '{}',
        is_demo BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        full_name VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL,
        hospital_id VARCHAR(50) REFERENCES hospitals(id) ON DELETE SET NULL,
        badge_number VARCHAR(50),
        avatar_initials VARCHAR(6) NOT NULL,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS emergency_requests (
        id VARCHAR(50) PRIMARY KEY,
        patient_name VARCHAR(255) NOT NULL,
        service_type VARCHAR(100) NOT NULL,
        urgency VARCHAR(50) NOT NULL,
        location VARCHAR(255) NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'New request',
        matched_hospital_id VARCHAR(50) REFERENCES hospitals(id) ON DELETE SET NULL,
        created_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        is_demo BOOLEAN NOT NULL DEFAULT FALSE,
        metadata JSONB NOT NULL DEFAULT '{}',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS referrals (
        id VARCHAR(50) PRIMARY KEY,
        request_id VARCHAR(50) REFERENCES emergency_requests(id) ON DELETE CASCADE,
        from_hospital_id VARCHAR(50) REFERENCES hospitals(id) ON DELETE SET NULL,
        to_hospital_id VARCHAR(50) REFERENCES hospitals(id) ON DELETE RESTRICT,
        assigned_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'Pending',
        priority VARCHAR(50) NOT NULL DEFAULT 'Normal',
        notes TEXT,
        is_demo BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS resource_logs (
        id SERIAL PRIMARY KEY,
        hospital_id VARCHAR(50) NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        metric VARCHAR(50) NOT NULL,
        delta INT NOT NULL,
        previous_val INT NOT NULL,
        new_val INT NOT NULL,
        reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id SERIAL PRIMARY KEY,
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        user_name VARCHAR(255) NOT NULL,
        user_role VARCHAR(50) NOT NULL,
        action VARCHAR(100) NOT NULL,
        entity_type VARCHAR(100) NOT NULL,
        entity_id VARCHAR(100),
        details JSONB NOT NULL DEFAULT '{}',
        ip_address VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query('COMMIT');
    await seedInitialData();
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function seedInitialData(): Promise<void> {
  const hospCheck = await pool.query('SELECT COUNT(*) FROM hospitals');
  if (parseInt(hospCheck.rows[0].count, 10) === 0) {
    const hospitals = [
      { id: 'H-001', name: 'Aurelia Medical Institute', short: 'AMI', area: 'Sector 62, Noida', dist: 2.4, beds: 12, icu: 4, spec: 8, status: 'Available', color: '#9c4b60', x: -2.7, z: -1.2, tags: ['Trauma', 'Cardiac', 'Neuro'], is_demo: true },
      { id: 'H-002', name: 'Crescent Multispeciality', short: 'CMH', area: 'Sector 50, Noida', dist: 4.8, beds: 7, icu: 2, spec: 5, status: 'Limited', color: '#b98b55', x: 1.9, z: -2.1, tags: ['Trauma', 'Orthopaedic'], is_demo: true },
      { id: 'H-003', name: 'St. Raphael Hospital', short: 'SRH', area: 'Indirapuram, Ghaziabad', dist: 7.1, beds: 18, icu: 6, spec: 11, status: 'Available', color: '#9c4b60', x: 2.9, z: 1.5, tags: ['Cardiac', 'Neuro', 'ICU'], is_demo: true },
      { id: 'H-004', name: 'Northgate Care Centre', short: 'NCC', area: 'Sector 18, Noida', dist: 5.3, beds: 0, icu: 0, spec: 4, status: 'At capacity', color: '#77716d', x: -1.2, z: 2.6, tags: ['General', 'Orthopaedic'], is_demo: true },
      { id: 'H-005', name: 'Veda Institute of Health', short: 'VIH', area: 'Sector 137, Noida', dist: 9.6, beds: 9, icu: 3, spec: 7, status: 'Available', color: '#9c4b60', x: -3.5, z: 2.3, tags: ['Trauma', 'ICU'], is_demo: true },
      { id: 'H-101', name: 'Apex Metropolitan Trauma Center', short: 'AMTC', area: 'Greater Noida West', dist: 3.8, beds: 24, icu: 8, spec: 14, status: 'Available', color: '#9c4b60', x: 0.8, z: 0.5, tags: ['Trauma', 'Cardiac', 'Neuro', 'ICU'], is_demo: false },
      { id: 'H-102', name: 'NCR Central Emergency Care', short: 'NCEC', area: 'Sector 128, Noida', dist: 6.2, beds: 14, icu: 5, spec: 9, status: 'Available', color: '#9c4b60', x: -0.5, z: -2.8, tags: ['Trauma', 'Orthopaedic', 'ICU'], is_demo: false },
    ];

    for (const h of hospitals) {
      await pool.query(
        `INSERT INTO hospitals (
          id, name, short_name, area, distance_km, general_beds_total, general_beds_available,
          icu_beds_total, icu_beds_available, specialists_count, status, color, coord_x, coord_z, tags, is_demo
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
        ON CONFLICT (id) DO NOTHING;`,
        [h.id, h.name, h.short, h.area, h.dist, h.beds + 15, h.beds, h.icu + 6, h.icu, h.spec, h.status, h.color, h.x, h.z, h.tags, h.is_demo]
      );
    }
  }

  const userCheck = await pool.query('SELECT COUNT(*) FROM users');
  if (parseInt(userCheck.rows[0].count, 10) === 0) {
    const hashedPass = await bcrypt.hash('CareBridge2026!', 10);
    const usersToSeed = [
      { email: 'coordinator@carebridge.health', fullName: 'Dr. Sarah Chen', role: 'coordinator', hospitalId: null, badge: 'NCR-COORD-01', initials: 'SC' },
      { email: 'staff@aurelia.health', fullName: 'Marcus Vance', role: 'hospital_staff', hospitalId: 'H-001', badge: 'AMI-STAFF-44', initials: 'MV' },
      { email: 'paramedic@carebridge.health', fullName: 'Alex Rivera (EMT-P)', role: 'paramedic', hospitalId: null, badge: 'NCR-UNIT-07', initials: 'AR' },
      { email: 'auditor@carebridge.health', fullName: 'Elena Rostova', role: 'auditor', hospitalId: null, badge: 'NCR-AUDIT-99', initials: 'ER' },
    ];
    for (const u of usersToSeed) {
      await pool.query(
        `INSERT INTO users (email, password_hash, full_name, role, hospital_id, badge_number, avatar_initials)
         VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (email) DO NOTHING;`,
        [u.email, hashedPass, u.fullName, u.role, u.hospitalId, u.badge, u.initials]
      );
    }
  }
}
