# UR Lead Bot — Quick Start (5 minutes)

## 1. Create Railway Project

1. Go to https://railway.app/login
2. Sign up or login with GitHub
3. Create new project → Empty Project
4. Add PostgreSQL service
5. Copy `DATABASE_URL` from PostgreSQL variables

## 2. Deploy Code

```bash
# Clone or create repo
mkdir ur-lead-bot && cd ur-lead-bot
git init

# Copy all files from /home/claude/ur-lead-bot to here
# Then:
git add .
git commit -m "Initial commit"
git push origin main
```

In Railway dashboard:
- Connect GitHub repo
- Deploy from Git

## 3. Set Environment Variables

In Railway dashboard, go to your app settings and add these variables:

```
ANTHROPIC_API_KEY=sk-ant-xxxxx
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
EMAIL_FROM=your-email@gmail.com
EMAIL_TO=jonathan.low@ur.app
NODE_ENV=production
RUN_ON_STARTUP=false
```

**For Gmail:**
1. Enable 2FA: https://myaccount.google.com/security
2. Generate App Password: https://myaccount.google.com/apppasswords
3. Use 16-character password in `SMTP_PASS`

## 4. Initialize Database

In Railway:
```bash
railway run npm run migrate
```

This creates the necessary tables (one-time only).

## 5. Test

Once deployed:
```bash
curl https://your-railway-url.railway.app/health
```

Should return: `{ "status": "healthy", ... }`

## 6. First Run (Optional)

Manually trigger first search:
```bash
curl -X POST https://your-railway-url.railway.app/trigger-search
```

Wait 2-3 minutes. Check email (jonathan.low@ur.app) for report.

## 7. Done!

Bot now runs every day at 09:00 UTC automatically.

### Monitor anytime:
```bash
# View stats
curl https://your-railway-url.railway.app/stats

# Check logs
railway logs
```

---

## Troubleshooting

**Bot not running?**
- Check Railway logs: `railway logs`
- Verify environment variables are set
- Test manual trigger: `curl -X POST /trigger-search`

**No email received?**
- Verify SMTP credentials are correct
- Check Gmail app password (not regular password)
- Verify EMAIL_TO is correct
- Check spam folder

**No leads in database?**
- Run manual trigger to test: `POST /trigger-search`
- Check Anthropic API key is valid
- Verify web search is enabled in Anthropic console

**Database error?**
- Verify DATABASE_URL environment variable
- Run migration again: `railway run npm run migrate`
- Check PostgreSQL is running

---

## Expected Output

After first run, you'll receive daily emails at 09:00 UTC with:

- **New leads count** (typically 15-25)
- **Tier breakdown** (Tier 1: 5-8, Tier 2: 8-12, Tier 3: 2-5)
- **Top 3 Tier 1 prospects** (with likelihood scores)
- **Geographic breakdown** (APAC, EU, Global splits)
- **CSV file** (ready for spreadsheet)
- **JSONL file** (ready for CRM import)

Database grows by 15-25 companies per day, hitting 300-500 leads per month.

---

## Cost

| Component | Est. Cost |
|-----------|-----------|
| Anthropic API | ~$10/month |
| Railway (free tier) | $0 |
| Gmail SMTP | Free |
| **Total** | ~$10/month |

---

## Next Steps

1. ✅ Deploy to Railway (5 min)
2. ✅ Set environment variables (2 min)
3. ✅ Run migration (1 min)
4. ✅ Wait for first 09:00 UTC run (or manual trigger)
5. ✅ Check email for daily report
6. ✅ Open CSV in Google Sheets
7. ✅ Filter by Tier 1, Likelihood >85%
8. ✅ Start outreach!

Questions? Check README.md for detailed documentation.
