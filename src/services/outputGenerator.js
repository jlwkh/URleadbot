const { stringify } = require('csv-stringify/sync');

class OutputGenerator {
  generateCSV(leads) {
    const columns = [
      'company_name',
      'parent_company',
      'description',
      'icp_tier',
      'primary_email',
      'contact_name',
      'linkedin_url',
      'twitter_handle',
      'primary_market',
      'estimated_user_base',
      'regulatory_status',
      'company_stage',
      'key_integration_angle',
      'integration_complexity',
      'likelihood_score',
      'icp_confidence',
      'contact_confidence',
      'us_exposure',
      'regulatory_risk',
      'recommended_next_step',
      'needs_manual_verification',
    ];

    try {
      const data = leads.map(lead => 
        columns.map(col => lead[col] ?? '')
      );

      const csv = stringify(
        data,
        {
          header: true,
          columns: columns,
          bom: true,
        }
      );

      return csv;
    } catch (error) {
      console.error('CSV generation error:', error);
      return this.generateCSVManual(leads, columns);
    }
  }

  generateCSVManual(leads, fields) {
    // Header row
    let csv = fields.join(',') + '\n';

    // Data rows
    for (const lead of leads) {
      const row = fields.map(field => {
        const value = lead[field];
        // Escape quotes and wrap in quotes if contains comma
        if (value === null || value === undefined) {
          return '';
        }
        const strValue = String(value);
        if (strValue.includes(',') || strValue.includes('"') || strValue.includes('\n')) {
          return '"' + strValue.replace(/"/g, '""') + '"';
        }
        return strValue;
      });
      csv += row.join(',') + '\n';
    }

    return csv;
  }

  generateJSONL(leads) {
    return leads
      .map(lead => JSON.stringify({
        name: lead.company_name,
        parent_company: lead.parent_company,
        description: lead.description,
        icp_tier: lead.icp_tier,
        icp_reasoning: lead.icp_reasoning,
        likelihood: lead.likelihood_score,
        likelihood_tier: this.getLikelihoodTier(lead.likelihood_score),
        primary_email: lead.primary_email,
        contact_name: lead.contact_name,
        linkedin_url: lead.linkedin_url,
        twitter_handle: lead.twitter_handle,
        website_contact_form: lead.website_contact_form,
        phone: lead.phone,
        discord_server: lead.discord_server,
        primary_market: lead.primary_market,
        estimated_user_base: lead.estimated_user_base,
        regulatory_status: lead.regulatory_status,
        company_stage: lead.company_stage,
        key_integration_angle: lead.key_integration_angle,
        integration_complexity: lead.integration_complexity,
        icp_confidence: lead.icp_confidence,
        contact_confidence: lead.contact_confidence,
        us_exposure: lead.us_exposure,
        regulatory_risk: lead.regulatory_risk,
        recommended_next_step: lead.recommended_next_step,
        needs_manual_verification: lead.needs_manual_verification,
        date_found: new Date().toISOString(),
      }))
      .join('\n');
  }

  getLikelihoodTier(score) {
    if (score > 85) return 'TOP_PRIORITY';
    if (score > 75) return 'HIGH';
    if (score > 65) return 'MEDIUM';
    if (score > 50) return 'LOW';
    return 'VERY_LOW';
  }
}

module.exports = OutputGenerator;
