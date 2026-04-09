const express = require('express');
const { stringify } = require('csv-stringify/sync'); // Fixed: was json2csv
const router = express.Router();

module.exports = (pool) => {
  // Serve dashboard HTML
  router.get('/', (req, res) => {
    res.sendFile(__dirname + '/../public/dashboard.html');
  });

  // API: Get all leads with filters
  router.get('/api/leads', async (req, res) => {
    try {
      const {
        tier = null,
        market = null,
        minLikelihood = 0,
        maxLikelihood = 100,
        sortBy = 'likelihood',
        sortOrder = 'DESC',
        limit = 100,
        offset = 0,
        search = ''
      } = req.query;

      let query = 'SELECT * FROM leads WHERE 1=1';
      const params = [];

      // Filters
      if (tier && tier !== 'all') {
        query += ` AND icp_tier = $${params.length + 1}`;
        params.push(tier);
      }

      if (market && market !== 'all') {
        query += ` AND primary_market = $${params.length + 1}`;
        params.push(market);
      }

      query += ` AND likelihood_score >= $${params.length + 1}`;
      params.push(minLikelihood);

      query += ` AND likelihood_score <= $${params.length + 1}`;
      params.push(maxLikelihood);

      // Search
      if (search) {
        query += ` AND (company_name ILIKE $${params.length + 1} OR description ILIKE $${params.length + 2})`;
        params.push(`%${search}%`);
        params.push(`%${search}%`);
      }

      // Validate sort fields to prevent SQL injection
      const validSortFields = ['likelihood_score', 'company_name', 'date_first_found', 'icp_tier', 'primary_market'];
      const sortField = validSortFields.includes(sortBy) ? sortBy : 'likelihood_score';
      const order = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

      // Get total count
      const countQuery = query.replace('SELECT *', 'SELECT COUNT(*) as total');
      const countResult = await pool.query(countQuery, params);
      const total = parseInt(countResult.rows[0].total);

      // Get paginated results
      query += ` ORDER BY ${sortField} ${order} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
      params.push(limit);
      params.push(offset);

      const result = await pool.query(query, params);

      res.json({
        success: true,
        data: result.rows,
        pagination: {
          total,
          limit: parseInt(limit),
          offset: parseInt(offset),
          pages: Math.ceil(total / limit)
        }
      });
    } catch (error) {
      console.error('API error:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // API: Get single lead details
  router.get('/api/leads/:id', async (req, res) => {
    try {
      const result = await pool.query(
        'SELECT * FROM leads WHERE id = $1',
        [req.params.id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, error: 'Lead not found' });
      }

      res.json({ success: true, data: result.rows[0] });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // API: Get dashboard stats
  router.get('/api/stats', async (req, res) => {
    try {
      const stats = await pool.query(`
        SELECT 
          COUNT(*) as total_leads,
          COUNT(CASE WHEN icp_tier LIKE 'TIER_1%' THEN 1 END) as tier_1,
          COUNT(CASE WHEN icp_tier LIKE 'TIER_2%' THEN 1 END) as tier_2,
          COUNT(CASE WHEN icp_tier LIKE 'TIER_3%' THEN 1 END) as tier_3,
          COUNT(CASE WHEN icp_tier = 'NOT_FIT' THEN 1 END) as not_fit,
          ROUND(AVG(likelihood_score)) as avg_likelihood,
          COUNT(CASE WHEN us_exposure = true THEN 1 END) as us_exposure_count,
          COUNT(CASE WHEN regulatory_risk = true THEN 1 END) as regulatory_risk_count,
          MAX(date_first_found) as last_lead_found,
          COUNT(DISTINCT primary_market) as markets_represented
        FROM leads
      `);

      res.json({ success: true, data: stats.rows[0] });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // API: Get leads by tier (for charts)
  router.get('/api/chart/by-tier', async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT icp_tier, COUNT(*) as count
        FROM leads
        GROUP BY icp_tier
        ORDER BY count DESC
      `);

      res.json({ success: true, data: result.rows });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // API: Get leads by market (for charts)
  router.get('/api/chart/by-market', async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT primary_market, COUNT(*) as count
        FROM leads
        GROUP BY primary_market
        ORDER BY count DESC
      `);

      res.json({ success: true, data: result.rows });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // API: Get likelihood distribution (for chart)
  router.get('/api/chart/likelihood-distribution', async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT 
          CASE 
            WHEN likelihood_score >= 85 THEN '85-100'
            WHEN likelihood_score >= 75 THEN '75-84'
            WHEN likelihood_score >= 65 THEN '65-74'
            WHEN likelihood_score >= 50 THEN '50-64'
            ELSE '<50'
          END as range,
          COUNT(*) as count
        FROM leads
        GROUP BY range
        ORDER BY range DESC
      `);

      res.json({ success: true, data: result.rows });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // API: Export as CSV
  router.get('/api/export/csv', async (req, res) => {
    try {
      const {
        tier = null,
        market = null,
        minLikelihood = 0
      } = req.query;

      let query = 'SELECT * FROM leads WHERE 1=1';
      const params = [];

      if (tier && tier !== 'all') {
        query += ` AND icp_tier = $${params.length + 1}`;
        params.push(tier);
      }

      if (market && market !== 'all') {
        query += ` AND primary_market = $${params.length + 1}`;
        params.push(market);
      }

      query += ` AND likelihood_score >= $${params.length + 1}`;
      params.push(minLikelihood);

      query += ' ORDER BY likelihood_score DESC';

      const result = await pool.query(query, params);

      const fields = [
        'company_name',
        'description',
        'icp_tier',
        'likelihood_score',
        'primary_email',
        'contact_name',
        'linkedin_url',
        'twitter_handle',
        'primary_market',
        'key_integration_angle',
        'recommended_next_step'
      ];

      // Fixed: replaced json2csv Parser with csv-stringify
      const csv = stringify(result.rows, {
        header: true,
        columns: fields,
        bom: true,
      });

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="ur_leads_${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csv);
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // API: Export as JSONL
  router.get('/api/export/jsonl', async (req, res) => {
    try {
      const {
        tier = null,
        market = null,
        minLikelihood = 0
      } = req.query;

      let query = 'SELECT * FROM leads WHERE 1=1';
      const params = [];

      if (tier && tier !== 'all') {
        query += ` AND icp_tier = $${params.length + 1}`;
        params.push(tier);
      }

      if (market && market !== 'all') {
        query += ` AND primary_market = $${params.length + 1}`;
        params.push(market);
      }

      query += ` AND likelihood_score >= $${params.length + 1}`;
      params.push(minLikelihood);

      query += ' ORDER BY likelihood_score DESC';

      const result = await pool.query(query, params);

      const jsonl = result.rows
        .map(row => JSON.stringify(row))
        .join('\n');

      res.setHeader('Content-Type', 'application/x-jsonlines');
      res.setHeader('Content-Disposition', `attachment; filename="ur_leads_${new Date().toISOString().split('T')[0]}.jsonl"`);
      res.send(jsonl);
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // API: Mark lead as contacted
  router.patch('/api/leads/:id/contact', async (req, res) => {
    try {
      const result = await pool.query(
        'UPDATE leads SET contacted_date = NOW() WHERE id = $1 RETURNING *',
        [req.params.id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, error: 'Lead not found' });
      }

      res.json({ success: true, data: result.rows[0] });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // API: Mark lead as meeting booked
  router.patch('/api/leads/:id/meeting', async (req, res) => {
    try {
      const result = await pool.query(
        'UPDATE leads SET meeting_booked_date = NOW() WHERE id = $1 RETURNING *',
        [req.params.id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, error: 'Lead not found' });
      }

      res.json({ success: true, data: result.rows[0] });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
