# UR Lead Bot — Complete Project Structure

## File Manifest

```
ur-lead-bot/
├── src/
│   ├── server.js                          # Main Express app + scheduler
│   │   • Health check endpoint
│   │   • Manual trigger endpoint
│   │   • Stats endpoint
│   │   • Database initialization
│   │   • Scheduled task (node-cron at 09:00 UTC)
│   │   • Core runDailyLeadSearch() function
│   │
│   ├── services/
│   │   ├── leadDiscovery.js               # Web search + prospect extraction
│   │   │   • Executes 6 search queries
│   │   │   • Parses Anthropic API responses
│   │   │   • Returns raw prospect list
│   │   │
│   │   ├── leadProcessor.js               # ICP classification + scoring
│   │   │   • Contact verification (email, LinkedIn, Twitter, phone)
│   │   │   • ICP tier classification (9 tiers)
│   │   │   • Likelihood scoring (0-100%)
│   │   │   • Red flag detection (US exposure, regulatory risk)
│   │   │   • Recommendation generation
│   │   │
│   │   ├── emailService.js                # Email delivery
│   │   │   • Gmail SMTP integration
│   │   │   • Daily report generation
│   │   │   • CSV + JSONL attachment
│   │   │   • Retry logic with exponential backoff
│   │   │
│   │   └── outputGenerator.js             # CSV + JSONL generation
│   │       • CSV export (spreadsheet-ready)
│   │       • JSONL export (CRM-ready)
│   │       • Escaping and formatting
│   │
│   └── scripts/
│       └── migrate.js                     # Database initialization
│           • Creates leads table
│           • Creates audit_logs table
│           • Creates settings table
│           • Creates indexes
│
├── package.json                           # Dependencies
│   • @anthropic-ai/sdk (for web search + API calls)
│   • express (web server)
│   • pg (PostgreSQL client)
│   • node-cron (scheduled tasks)
│   • nodemailer (email delivery)
│   • json2csv (CSV generation)
│   • dotenv (environment variables)
│
├── .env.example                           # Configuration template
│   • DATABASE_URL
│   • ANTHROPIC_API_KEY
│   • SMTP credentials
│   • Email addresses
│
├── .env                                   # (LOCAL ONLY - not in repo)
│   • Actual credentials (gitignored)
│
├── .gitignore                             # Git ignore rules
│   • node_modules/
│   • .env
│   • *.log
│   • .vscode/, .idea/
│
├── Procfile                               # Railway deployment config
│   • web: node src/server.js
│
├── README.md                              # Comprehensive documentation
│   • Full setup instructions
│   • ICP framework explanation
│   • Architecture overview
│   • Troubleshooting guide
│   • Future enhancements
│
├── QUICK_START.md                         # 5-minute deployment guide
│   • Railway setup
│   • Environment variables
│   • Testing
│   • Cost overview
│
└── PROJECT_STRUCTURE.md                   # This file
    • Complete file listing
    • Purpose of each file
    • Database schema
```

## Database Schema

### Table: `leads`
Stores all discovered companies and their metadata.

```sql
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
  likelihood_score INT,                    -- 0-100
  icp_confidence DECIMAL(3,2),             -- 0.0-1.0
  contact_confidence DECIMAL(3,2),         -- 0.0-1.0
  us_exposure BOOLEAN,
  regulatory_risk BOOLEAN,
  recommended_next_step TEXT,
  needs_manual_verification BOOLEAN,
  contacted_date TIMESTAMP,
  meeting_booked_date TIMESTAMP,
  date_first_found TIMESTAMP NOT NULL,
  date_last_updated TIMESTAMP NOT NULL
);

Indexes:
- idx_icp_tier (for filtering by tier)
- idx_likelihood (for sorting by score)
- idx_date_found (for chronological queries)
- idx_us_exposure (for compliance)
- idx_regulatory_risk (for compliance)
```

### Table: `audit_logs`
Historical record of each search run (for monitoring).

```sql
CREATE TABLE audit_logs (
  id SERIAL PRIMARY KEY,
  event_type VARCHAR(50) NOT NULL,      -- 'search_started', 'search_completed', 'email_sent', etc.
  timestamp TIMESTAMP DEFAULT NOW(),
  details JSONB,                        -- Flexible field for run details
  leads_found INT,
  duplicates_filtered INT,
  duration_seconds INT
);
```

### Table: `settings`
Configuration and state persistence.

```sql
CREATE TABLE settings (
  id SERIAL PRIMARY KEY,
  key VARCHAR(100) UNIQUE NOT NULL,
  value TEXT,
  updated_at TIMESTAMP DEFAULT NOW()
);

Example rows:
- key: 'last_search_timestamp', value: '2026-04-09T09:15:23Z'
- key: 'total_leads_discovered', value: '360'
- key: 'total_duplicates_filtered', value: '1245'
- key: 'bot_enabled', value: 'true'
```

## Execution Flow

### Daily Scheduled Run (09:00 UTC)

```
09:00 UTC: Cron trigger fires
  ↓
1. Load historical database
   - Query: SELECT company_name FROM leads
   - Create Set<company_name> for deduplication
   - Result: 360 companies loaded
  ↓
2. Execute discovery (6 parallel searches)
   - Query 1: crypto exchange custody neobank debit card -US
   - Query 2: crypto wallet SEPA IBAN fiat rails Europe Asia
   - Query 3: DeFi DEX fiat off-ramp infrastructure
   - Query 4: institutional crypto custody European regulated
   - Query 5: web3 payroll stablecoin infrastructure
   - Query 6: RWA real world assets compliance infrastructure
   - Result: ~50-80 raw prospects
  ↓
3. Deduplicate
   - Filter prospects by company_name against Set
   - Fuzzy match at 85% threshold
   - Result: ~18-25 new prospects
  ↓
4. Process each lead
   For each prospect:
     a. Verify contact info
        - Extract: email, LinkedIn, Twitter, phone, Discord
        - Assess confidence: 0.3-0.95
     b. Classify ICP tier
        - Evaluate: UI ownership, KYC status, geography, stage
        - Assign: TIER_1A/1B/1C, TIER_2A/2B, TIER_3A/3B/3C, or NOT_FIT
     c. Score likelihood
        - Base: 50
        - Adjust by tier, geography, contact info, regulations
        - Final: 0-100
     d. Check red flags
        - US exposure? Regulatory risk?
     e. Generate recommendation
        - Email partnerships, call, demo, skip, etc.
   - Result: 18-25 processed leads with all metadata
  ↓
5. Save to database
   - INSERT INTO leads (all 25 fields)
   - ON CONFLICT (company_name) DO NOTHING
   - Result: All new leads appended
  ↓
6. Generate outputs
   - CSV: 25 rows × 20 columns
   - JSONL: 25 objects, newline-delimited
  ↓
7. Send email
   - To: jonathan.low@ur.app
   - Subject: UR Daily Lead Report — 2026-04-09
   - Body: Summary + metrics
   - Attachments: CSV + JSONL files
  ↓
09:15 UTC: Run completes (~15 min duration)
```

## API Response Examples

### GET /health
```json
{
  "status": "healthy",
  "timestamp": "2026-04-09T09:00:00Z"
}
```

### POST /trigger-search (Manual)
```json
{
  "success": true,
  "result": {
    "status": "success",
    "new_leads": 18,
    "duplicates_filtered": 56,
    "tier_breakdown": {
      "tier_1": 6,
      "tier_2": 10,
      "tier_3": 1,
      "not_fit": 3
    },
    "total_database_size": 360,
    "duration_seconds": 245,
    "completed_at": "2026-04-09T09:15:23Z"
  }
}
```

### GET /stats
```json
{
  "total_leads": 360,
  "tier_1_count": 95,
  "tier_2_count": 142,
  "tier_3_count": 89,
  "not_fit_count": 34,
  "avg_likelihood": 76.4,
  "last_lead_found": "2026-04-09T09:15:00Z"
}
```

## Environment Variables

Required (.env file):

```env
# Deployment
PORT=3000
NODE_ENV=production

# Database
DATABASE_URL=postgresql://user:pass@host:5432/ur_leads

# Anthropic API
ANTHROPIC_API_KEY=sk-ant-xxxxx

# Email (Gmail SMTP)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password-16-chars
EMAIL_FROM=your-email@gmail.com
EMAIL_TO=jonathan.low@ur.app

# Features
RUN_ON_STARTUP=false
LOG_LEVEL=info
```

## NPM Scripts

```bash
# Start production server
npm start

# Start with immediate test run
npm run dev

# Run database migration (one-time)
npm run migrate

# Test (alias for dev)
npm test
```

## Dependencies & Versions

| Package | Version | Purpose |
|---------|---------|---------|
| @anthropic-ai/sdk | ^0.24.0 | Web search + API calls |
| express | ^4.18.2 | Web server |
| pg | ^8.11.3 | PostgreSQL client |
| node-cron | ^3.0.3 | Scheduled tasks (09:00 UTC) |
| nodemailer | ^6.9.7 | Email delivery |
| json2csv | ^6.0.0 | CSV generation |
| dotenv | ^16.3.1 | Environment variable loading |
| cors | ^2.8.5 | CORS headers (optional) |
| helmet | ^7.1.0 | Security headers (optional) |

Total size: ~50 MB (includes node_modules)

## Development vs. Production

| Setting | Development | Production |
|---------|-------------|-----------|
| NODE_ENV | development | production |
| RUN_ON_STARTUP | true | false |
| Database | localhost | Railway PostgreSQL |
| SMTP | localhost (or test) | Gmail |
| Logging | console.log | structured logs |

## Deployment Targets

### Local (Development)
```bash
npm install
cp .env.example .env
# Edit .env with local credentials
npm run dev
```

### Railway (Production)
```bash
git push origin main
# Railway auto-deploys from Git
# Set environment variables in Railway dashboard
railway run npm run migrate
```

### Docker (Optional Future)
```bash
docker build -t ur-lead-bot .
docker run -e DATABASE_URL=... ur-lead-bot
```

## Maintenance & Monitoring

### Daily
- ✅ Automated (bot runs at 09:00 UTC)
- ✅ Check email for daily report
- ✅ Review top prospects

### Weekly
- Sort CSV by likelihood
- Filter Tier 1 + Likelihood >80%
- Start outreach to top 5-10

### Monthly
- Export full database
- Remove stale/inactive companies
- Update "contacted" flags
- Monitor conversion rate

### Quarterly
- Review search queries effectiveness
- Analyze ICP distribution
- Adjust thresholds if needed
- Plan product/market adjustments

## Scaling Considerations

Current setup handles:
- **15-25 leads per day** ✅
- **450-750 leads per month** ✅
- **5,000-10,000 leads per year** ✅

No scaling needed for:
- **1-2 years of operation**
- **Database size** (PostgreSQL handles millions of rows)
- **API calls** (Anthropic API supports thousands/day)
- **Email volume** (Gmail supports unlimited SMTP)

If you hit limits (unlikely):
1. Add async job queue (Bull.js)
2. Distribute searches across multiple processes
3. Implement database read replicas
4. Add caching layer (Redis)

---

## Summary

**Total lines of code:** ~1,500  
**Database tables:** 3  
**API endpoints:** 3  
**Scheduled tasks:** 1  
**External APIs:** Anthropic (web search + classification)  
**Email integration:** Gmail SMTP  
**Deployment:** Railway (free tier OK)  
**Cost:** ~$10/month  
**Maintenance:** Zero (fully automated)  

Ready to deploy!
