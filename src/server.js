require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const cron = require('node-cron');
const path = require('path');
const LeadDiscovery = require('./services/leadDiscovery');
const LeadProcessor = require('./services/leadProcessor');
const OutputGenerator = require('./services/outputGenerator');
const dashboardRoutes = require('./routes/dashboard');

const app = express();
const PORT = process.env.PORT || 3000;

// Database connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://localhost/ur_leads',
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false,
});

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Routes
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// Dashboard routes
app.use('/dashboard', dashboardRoutes(pool));

app.post('/trigger-search', async (req, res) => {
  try {
    console.log('Manual trigger received - starting lead search');
    const result = await runDailyLeadSearch();
    res.json({ 
      success: true, 
      message: 'Search completed',
      result 
    });
  } catch (error) {
    console.error('Error in manual trigger:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

app.get('/stats', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        COUNT(*) as total_leads,
        COUNT(CASE WHEN icp_tier = 'TIER_1' THEN 1 END) as tier_1_count,
        COUNT(CASE WHEN icp_tier = 'TIER_2' THEN 1 END) as tier_2_count,
        COUNT(CASE WHEN icp_tier = 'TIER_3' THEN 1 END) as tier_3_count,
        COUNT(CASE WHEN icp_tier = 'NOT_FIT' THEN 1 END) as not_fit_count,
        AVG(likelihood_score) as avg_likelihood,
        MAX(date_first_found) as last_lead_found
      FROM leads
    `);
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Core daily search function
async function runDailyLeadSearch() {
  const startTime = new Date();
  console.log(`[${startTime.toISOString()}] Starting daily lead search`);

  try {
    // 1. Load historical database
    const historicalLeads = await pool.query(
      'SELECT LOWER(company_name) as name FROM leads'
    );
    const historicalNames = new Set(
      historicalLeads.rows.map(r => r.name)
    );
    console.log(`Loaded ${historicalNames.size} historical leads for deduplication`);

    // 2. Execute discovery
    const discovery = new LeadDiscovery(process.env.ANTHROPIC_API_KEY);
    const rawProspects = await discovery.executeSearchBatch();
    console.log(`Discovered ${rawProspects.length} raw prospects`);

    // 3. Deduplicate
    const newProspects = rawProspects.filter(p => 
      !historicalNames.has(p.company_name.toLowerCase())
    );
    const duplicatesFiltered = rawProspects.length - newProspects.length;
    console.log(`Filtered ${duplicatesFiltered} duplicates, ${newProspects.length} new leads`);

    // 4. Process each lead (classify, verify, score)
    const processor = new LeadProcessor();
    const processedLeads = [];
    
    for (const prospect of newProspects) {
      try {
        const processed = await processor.process(prospect);
        if (processed.icp_confidence > 0.6 && processed.contact_confidence > 0.7) {
          processedLeads.push(processed);
        } else {
          processed.needs_manual_verification = true;
          processedLeads.push(processed);
        }
      } catch (error) {
        console.error(`Error processing ${prospect.company_name}:`, error.message);
      }
    }

    console.log(`Processed ${processedLeads.length} leads (${processedLeads.filter(l => l.icp_tier === 'TIER_1A' || l.icp_tier === 'TIER_1B' || l.icp_tier === 'TIER_1C').length} Tier 1)`);

    // 6. Save to database
    for (const lead of processedLeads) {
      await saveLead(pool, lead);
    }

    // 7. Generate outputs (stored in database, accessible via dashboard)
    const outputGenerator = new OutputGenerator();
    const csv = outputGenerator.generateCSV(processedLeads);
    const jsonl = outputGenerator.generateJSONL(processedLeads);
    
    // Note: Email sending removed - dashboard is primary interface
    // If you want to re-enable email, uncomment emailService import and add back here

    const endTime = new Date();
    const duration = (endTime - startTime) / 1000;

    const summary = {
      status: 'success',
      new_leads: processedLeads.length,
      duplicates_filtered: duplicatesFiltered,
      tier_breakdown: {
        tier_1: processedLeads.filter(l => l.icp_tier.startsWith('TIER_1')).length,
        tier_2: processedLeads.filter(l => l.icp_tier.startsWith('TIER_2')).length,
        tier_3: processedLeads.filter(l => l.icp_tier.startsWith('TIER_3')).length,
        not_fit: processedLeads.filter(l => l.icp_tier === 'NOT_FIT').length,
      },
      total_database_size: historicalNames.size + processedLeads.length,
      duration_seconds: duration,
      completed_at: endTime.toISOString(),
    };

    console.log('Daily search completed:', summary);
    return summary;

  } catch (error) {
    console.error('Error in runDailyLeadSearch:', error);
    throw error;
  }
}

// Save lead to database
async function saveLead(pool, lead) {
  const query = `
    INSERT INTO leads (
      company_name, parent_company, description, icp_tier,
      primary_email, contact_name, linkedin_url, twitter_handle,
      website_contact_form, phone, discord_server, primary_market,
      estimated_user_base, regulatory_status, company_stage,
      key_integration_angle, integration_complexity, likelihood_score,
      icp_confidence, contact_confidence, us_exposure, regulatory_risk,
      recommended_next_step, needs_manual_verification,
      date_first_found, date_last_updated
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
      $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
      $21, $22, $23, $24, $25, $26
    )
    ON CONFLICT (company_name) DO NOTHING
  `;

  const values = [
    lead.company_name,
    lead.parent_company || null,
    lead.description,
    lead.icp_tier,
    lead.primary_email || null,
    lead.contact_name || null,
    lead.linkedin_url || null,
    lead.twitter_handle || null,
    lead.website_contact_form || false,
    lead.phone || null,
    lead.discord_server || null,
    lead.primary_market,
    lead.estimated_user_base || null,
    lead.regulatory_status,
    lead.company_stage,
    lead.key_integration_angle,
    lead.integration_complexity,
    lead.likelihood_score,
    lead.icp_confidence,
    lead.contact_confidence,
    lead.us_exposure || false,
    lead.regulatory_risk || false,
    lead.recommended_next_step,
    lead.needs_manual_verification || false,
    new Date(),
    new Date(),
  ];

  try {
    await pool.query(query, values);
  } catch (error) {
    console.error(`Error saving lead ${lead.company_name}:`, error.message);
  }
}

// Schedule daily task
// Format: 0 9 * * * (09:00 UTC every day)
cron.schedule('0 16 * * 5', async () => {
  console.log('🤖 Scheduled weekly lead search starting (Saturday 00:00 UTC+8)...');
  try {
    await runDailyLeadSearch();
  } catch (error) {
    console.error('Scheduled task failed:', error);
  }
});

// Alternative: Run on startup for testing (comment out for production)
if (process.env.RUN_ON_STARTUP === 'true') {
  setTimeout(() => {
    console.log('Running initial search on startup...');
    runDailyLeadSearch().catch(console.error);
  }, 2000);
}

// Initialize database on startup
async function initializeDatabase() {
  try {
    console.log('Initializing database...');
    
    // Check if leads table exists
    const tableExists = await pool.query(`
      SELECT EXISTS(
        SELECT 1 FROM information_schema.tables 
        WHERE table_name = 'leads'
      )
    `);

    if (!tableExists.rows[0].exists) {
      console.log('Creating leads table...');
      await pool.query(`
        CREATE TABLE leads (
          id SERIAL PRIMARY KEY,
          company_name VARCHAR(255) UNIQUE NOT NULL,
          parent_company VARCHAR(255),
          description TEXT,
          icp_tier VARCHAR(20) NOT NULL,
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
        CREATE INDEX idx_date_found ON leads(date_first_found);
      `);
      console.log('Database initialized successfully');
    } else {
      console.log('Leads table already exists');
    }

  } catch (error) {
    console.error('Database initialization error:', error);
    process.exit(1);
  }
}

// Start server
async function start() {
  try {
    await initializeDatabase();
    
    app.listen(PORT, () => {
      console.log(`🚀 UR Lead Generation Bot running on port ${PORT}`);
      console.log(`📅 Weekly search scheduled for Saturday 00:00 UTC+8 (Friday 16:00 UTC)`);
      console.log(`✉️ Email: ${process.env.EMAIL_TO || 'jonathan.low@ur.app'}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

start();

module.exports = { app, pool, runDailyLeadSearch };
