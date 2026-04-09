# UR Lead Dashboard — User Guide

## Overview

**No email needed.** Instead of emailing you daily reports, the bot stores all leads in a searchable web dashboard that you can access anytime at:

```
https://your-railway-url.railway.app/dashboard
```

The dashboard provides:
- 📊 Real-time statistics and charts
- 🔍 Advanced filtering and search
- 📋 Sortable leads table
- 📥 One-click CSV/JSONL export
- ✅ Track contacted leads

---

## Dashboard Overview

### 1. Header
Shows title and current status.

### 2. Statistics Cards
Quick overview of your lead database:
- **Total Leads** — All discovered companies
- **Tier 1 (Ideal)** — Your best prospects
- **Tier 2 (Strong)** — Good fit prospects
- **Avg Likelihood** — Average quality score
- **Markets** — Geographic coverage
- **US Exposure** — Flagged leads for compliance review

### 3. Charts
Three interactive charts:
- **Leads by Tier** — Doughnut chart showing distribution
- **Leads by Market** — Bar chart (EU, APAC, Global, etc.)
- **Likelihood Distribution** — Score distribution (85-100%, 75-84%, etc.)

### 4. Control Panel
Filter and search options:
- **Search** — Find by company name or description
- **ICP Tier** — Filter by tier (Tier 1A, 1B, 1C, 2A, 2B, 3A, 3B, 3C, NOT_FIT)
- **Market** — Filter by region (EU, APAC, Global, Americas, Other)
- **Min Likelihood** — Show only leads above score (default 0%)

**Buttons:**
- **Reset** — Clear all filters
- **Apply Filters** — Search with current filters
- **Export CSV** — Download spreadsheet
- **Export JSONL** — Download for CRM import

### 5. Leads Table
Sortable table with columns:
- **Company** — Name + brief description
- **Tier** — ICP classification (color-coded)
- **Market** — Geographic region
- **Likelihood** — Fit score 0-100%
- **Email** — Contact (clickable)
- **Market** — Region
- **Actions** — Mark as contacted

### 6. Pagination
Navigate through pages (50 leads per page).

---

## How to Use

### View All Leads
1. Go to `/dashboard`
2. Dashboard loads automatically with all leads
3. See stats, charts, and table

### Filter by Tier
1. Select **ICP Tier** dropdown
2. Choose: Tier 1A, 1B, 1C, 2A, 2B, 3A, 3B, 3C, or NOT_FIT
3. Click **Apply Filters**
4. Table updates instantly

### Find High-Value Prospects
1. Set **ICP Tier** → Tier 1 (any variant)
2. Set **Min Likelihood** → 85
3. Click **Apply Filters**
4. Get your top prospects sorted by likelihood

### Search by Company Name
1. Type in **Search** box: "Bybit", "wallet", "custody", etc.
2. Click **Apply Filters**
3. Instant search across company names and descriptions

### Filter by Region
1. Select **Market** dropdown
2. Choose: EU, APAC, Global, Americas, or Other
3. Click **Apply Filters**
4. See only companies in that region

### Export for Outreach
**CSV (for spreadsheet):**
1. Apply your filters
2. Click **Export CSV**
3. Opens in Excel / Google Sheets
4. Ready for sorting, adding notes, tracking

**JSONL (for CRM):**
1. Apply your filters
2. Click **Export JSONL**
3. Import to Salesforce, HubSpot, Pipedrive, etc.
4. Leads populated as contacts

### Mark a Lead as Contacted
1. Find the company in the table
2. Click **Contacted** button
3. Lead records contact date in database
4. Useful for tracking outreach progress

---

## Use Cases

### Daily Morning Routine
1. Open dashboard
2. View new stats (see overnight growth)
3. Filter: Tier 1 + Likelihood >85%
4. Pick top 5 leads
5. Email them manually (copy email from dashboard)
6. Mark as "Contacted"
7. Move on with your day

### Weekly Outreach Report
1. Filter by date (optional feature)
2. Export CSV
3. Add "Outreach Status" column in Google Sheets
4. Track responses
5. Update CRM

### Monthly Strategy Review
1. View charts to see market distribution
2. Analyze which tiers have best conversion
3. Adjust filtering strategy if needed
4. Export full database for analysis

### CRM Integration
1. Filter by **Tier 1** + **Min Likelihood 75%**
2. Click **Export JSONL**
3. Import to Salesforce/HubSpot
4. Leads sync automatically
5. Track in your sales pipeline

---

## Features Detail

### Filtering

**Single Filter:**
- Set Tier → Apply (shows only that tier)

**Multiple Filters:**
- Tier: "Tier 1B"
- Market: "EU"
- Min Likelihood: "80"
- Search: "wallet"
- Click Apply → Shows all matching leads

**Filters are cumulative** — all conditions must match.

### Sorting

Click column header to sort:
- **Company** — Sort A-Z
- **Tier** — Sort alphabetically
- **Likelihood** — Sort by score (highest first)

Table re-sorts on each page load.

### Search

Search box looks across:
- Company name (exact match)
- Description (fuzzy match)

Example searches:
- "Bybit" → Finds Bybit
- "wallet" → Finds all wallets
- "IBAN" → Finds companies mentioning IBAN
- "Europe" → Finds European companies

### Export

**CSV:**
- Ready for Excel / Google Sheets
- Columns: company, tier, likelihood, email, market, etc.
- Filename: `ur_leads_2026-04-09.csv`
- Retains applied filters

**JSONL:**
- One JSON object per line
- Ready for CRM import (Salesforce, HubSpot, Pipedrive)
- All fields included
- Filename: `ur_leads_2026-04-09.jsonl`
- Retains applied filters

### Contact Tracking

**Mark as Contacted:**
1. Click button in Actions column
2. Records current date/time
3. Useful for tracking outreach
4. Data persists in database

---

## Tips & Tricks

### Find Your Best Prospects
```
Filter: Tier 1A + Min Likelihood 90%
Export: CSV
Result: Your top 10-20 most qualified leads
```

### Build an Outreach List
```
Filter: Tier 1 + Min Likelihood 75%
Export: JSONL
Import: To your CRM
Result: Sales pipeline ready for outreach
```

### Track European Growth
```
Filter: Market = EU
Chart: Shows EU distribution
Export: CSV
Result: EU-focused outreach list
```

### Monitor Compliance
```
View: "US Exposure" stat
Filter: (optional - we auto-flag these)
Result: Know which leads need special handling
```

### Weekly Metrics
```
1. View stats (total, tier breakdown, avg likelihood)
2. Note numbers
3. Compare week-over-week
4. Track growth of Tier 1 leads
```

---

## Mobile Friendly

Dashboard works on mobile:
- Responsive design
- Touch-friendly buttons
- Filters stack vertically
- Table scrolls horizontally
- Full functionality

---

## Performance

- **Load time:** <2 seconds
- **Search:** Instant (filters on page)
- **Export:** 1-5 seconds (depends on size)
- **Charts:** Real-time (updates with filters)

---

## Troubleshooting

### Dashboard not loading
- Check URL: `https://your-railway-url/dashboard`
- Verify Railway app is running: visit `/health` endpoint
- Clear browser cache (Ctrl+Shift+Delete)

### Charts not showing
- Browser JavaScript disabled? Enable it
- Chart data loading? Charts appear after 2-3 seconds
- Try refresh (Cmd+R or Ctrl+R)

### Export not downloading
- Check browser download folder
- Check if popup was blocked
- Try different export format (CSV or JSONL)
- Verify you have filters applied first

### Data looks stale
- Dashboard auto-loads latest data
- Bot runs at 09:00 UTC daily
- Manual trigger: `curl -X POST /trigger-search` (from terminal)
- Page loads newest data on refresh

### Can't find a lead I know exists
- Try broader search (fewer filters)
- Check spelling of company name
- Lead may not have been discovered yet
- Check if it's marked NOT_FIT

---

## Browser Compatibility

Works on:
- Chrome/Chromium (latest)
- Safari (latest)
- Firefox (latest)
- Edge (latest)

---

## Privacy & Security

- Dashboard is private (accessible at your Railway URL)
- No data sent to external services
- All data stored in your PostgreSQL database
- Exports are local files only

---

## Keyboard Shortcuts

- **Cmd+K / Ctrl+K** — Focus search (coming soon)
- **Enter** — Apply filters
- **Esc** — Clear search (coming soon)

---

## API Behind the Dashboard

The dashboard uses these REST APIs (you can call directly):

**Get all leads:**
```bash
GET /dashboard/api/leads?tier=TIER_1&minLikelihood=85
```

**Get statistics:**
```bash
GET /dashboard/api/stats
```

**Export CSV:**
```bash
GET /dashboard/api/export/csv?tier=TIER_1
```

**Export JSONL:**
```bash
GET /dashboard/api/export/jsonl?tier=TIER_1
```

**Mark contacted:**
```bash
PATCH /dashboard/api/leads/{id}/contact
```

---

## Next Steps

1. **Deploy to Railway** (follow QUICK_START.md)
2. **Visit dashboard:** `https://your-url/dashboard`
3. **Explore the data** (it's auto-populated by the bot)
4. **Filter and export** for outreach
5. **Track progress** using the contact feature

No email setup needed — just browse your dashboard!

---

## Questions?

See README.md for full documentation.
