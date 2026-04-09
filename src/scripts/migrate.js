require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://localhost/ur_leads',
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false,
});

async function migrate() {
  try {
    console.log('🔄 Starting database migration...');

    // Create leads table
    console.log('📋 Creating leads table...');
    await pool.query(`
      DROP TABLE IF EXISTS leads CASCADE;
      
      CREATE TABLE leads (
        id SERIAL PRIMARY KEY,
        company_name VARCHAR(255) UNIQUE NOT NULL,
        parent_company VARCHAR(255),
        description TEXT,
        icp_tier VARCHAR(20) NOT NULL,
        icp_reasoning TEXT,
        primary_email VARCHAR(255),
        contact_name VARCHAR(255),
        linkedin_url VARCHAR(500),
        twitter_handle VARCHAR(100),
        website_contact_form BOOLEAN,
        phone VARCHAR(20),
        discord_server VARCHAR(500),
        primary_market VARCHAR(100),
        estimated_user_base VARCHAR(100),
        regulatory_status VARCHAR(255),
        company_stage VARCHAR(50),
        key_integration_angle TEXT,
        integration_complexity VARCHAR(20),
        likelihood_score INT,
        icp_confidence DECIMAL(3,2),
        contact_confidence DECIMAL(3,2),
        us_exposure BOOLEAN,
        regulatory_risk BOOLEAN,
        recommended_next_step TEXT,
        needs_manual_verification BOOLEAN,
        contacted_date TIMESTAMP,
        meeting_booked_date TIMESTAMP,
        date_first_found TIMESTAMP NOT NULL DEFAULT NOW(),
        date_last_updated TIMESTAMP NOT NULL DEFAULT NOW()
      );
      
      CREATE INDEX idx_icp_tier ON leads(icp_tier);
      CREATE INDEX idx_likelihood ON leads(likelihood_score);
      CREATE INDEX idx_date_found ON leads(date_first_found DESC);
      CREATE INDEX idx_us_exposure ON leads(us_exposure);
      CREATE INDEX idx_regulatory_risk ON leads(regulatory_risk);
    `);

    // Create audit log table
    console.log('📝 Creating audit log table...');
    await pool.query(`
      DROP TABLE IF EXISTS audit_logs CASCADE;
      
      CREATE TABLE audit_logs (
        id SERIAL PRIMARY KEY,
        event_type VARCHAR(50) NOT NULL,
        timestamp TIMESTAMP DEFAULT NOW(),
        details JSONB,
        leads_found INT,
        duplicates_filtered INT,
        duration_seconds INT
      );
      
      CREATE INDEX idx_event_type ON audit_logs(event_type);
      CREATE INDEX idx_timestamp ON audit_logs(timestamp DESC);
    `);

    // Create settings table
    console.log('⚙️ Creating settings table...');
    await pool.query(`
      DROP TABLE IF EXISTS settings CASCADE;
      
      CREATE TABLE settings (
        id SERIAL PRIMARY KEY,
        key VARCHAR(100) UNIQUE NOT NULL,
        value TEXT,
        updated_at TIMESTAMP DEFAULT NOW()
      );
      
      INSERT INTO settings (key, value) VALUES
        ('last_search_timestamp', '2026-01-01T00:00:00Z'),
        ('total_leads_discovered', '0'),
        ('total_duplicates_filtered', '0'),
        ('bot_enabled', 'true');
    `);

    console.log('✅ Migration completed successfully!');
    console.log('\nDatabase ready for UR Lead Generation Bot');
    console.log('Tables created:');
    console.log('  - leads (main table for discovered companies)');
    console.log('  - audit_logs (run history and metrics)');
    console.log('  - settings (configuration and state)');

    await pool.end();
    process.exit(0);

  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    await pool.end();
    process.exit(1);
  }
}

migrate();
