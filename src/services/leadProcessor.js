const Anthropic = require('@anthropic-ai/sdk');

class LeadProcessor {
  constructor(apiKey) {
    // Haiku is sufficient for structured extraction + classification
    this.client = new Anthropic({ apiKey: apiKey || process.env.ANTHROPIC_API_KEY });
    this.competitorList = new Set([
      'wise', 'revolut', 'stripe', 'transak', 'moonpay', 'ramp',
      'circle', 'paypal', 'square', 'skrill', 'neteller'
    ]);
  }

  async process(prospect) {
    console.log(`Processing: ${prospect.company_name}`);

    // Single API call for both contact info and ICP classification (was 2 calls)
    const analysis = await this.analyzeProspect(prospect);

    const likelihood = this.scoreLikelihood(prospect, analysis.classification, analysis.contact);
    const { us_exposure, regulatory_risk } = this.checkRedFlags(prospect, analysis.classification);
    const recommended_next_step = this.generateRecommendation(
      analysis.classification.tier,
      likelihood,
      analysis.contact
    );

    return {
      company_name: prospect.company_name,
      parent_company: prospect.parent_company || null,
      description: prospect.description,
      icp_tier: analysis.classification.tier,
      icp_reasoning: analysis.classification.reasoning,
      primary_email: analysis.contact.email,
      contact_name: analysis.contact.name,
      linkedin_url: analysis.contact.linkedin,
      twitter_handle: analysis.contact.twitter,
      website_contact_form: analysis.contact.has_contact_form,
      phone: analysis.contact.phone,
      discord_server: analysis.contact.discord,
      primary_market: analysis.classification.primary_market,
      estimated_user_base: analysis.classification.estimated_user_base,
      regulatory_status: analysis.classification.regulatory_status,
      company_stage: analysis.classification.stage,
      key_integration_angle: analysis.classification.key_angle,
      integration_complexity: analysis.classification.integration_complexity,
      likelihood_score: likelihood.score,
      icp_confidence: analysis.classification.confidence,
      contact_confidence: analysis.contact.confidence,
      us_exposure,
      regulatory_risk,
      recommended_next_step,
      needs_manual_verification: likelihood.score < 60 || analysis.contact.confidence < 0.7,
    };
  }

  async analyzeProspect(prospect) {
    const prompt = `Analyze this crypto/web3 company for UR Banking's B2B sales pipeline.

Company: ${prospect.company_name}
Website: ${prospect.website || 'Unknown'}
Description: ${prospect.description}
Key signals: ${Array.isArray(prospect.key_signals) ? prospect.key_signals.join(', ') : (prospect.key_signals || 'None')}

## Task 1 — Contact Info
From public knowledge, find:
- Primary business email (partnerships@, hello@, bd@, etc.)
- Key contact name (CEO, BD lead, Head of Partnerships)
- LinkedIn company URL
- Twitter/X handle
- Phone number
- Discord server URL
- Whether they have a website contact form

## Task 2 — ICP Classification
Classify into UR's ICP tiers:

TIER_1A: Non-custodial wallets (users manage own keys; UR = fiat rail). Integration: LOW.
TIER_1B: CEXs/large platforms with own UX (already KYC'd users). Integration: MEDIUM.
TIER_1C: Non-US cross-border payment / international corridor infrastructure. Integration: MEDIUM-HIGH.
TIER_2A: Custody platforms building neobank (EthenaPay-style). Integration: MEDIUM.
TIER_2B: Institutional/RWA platforms needing on-chain settlement + multi-currency. Integration: HIGH.
TIER_3A: Pure DeFi protocols (no user relationship; off-ramp button only). Integration: LOW-MEDIUM.
TIER_3B: Web3 payroll / corporate treasury. Integration: MEDIUM-HIGH.
TIER_3C: Pipes-only players (bulk IBAN/SEPA arbitrage — compliance risk). AVOID.
NOT_FIT: Direct competitors (Wise/Revolut/Stripe/Transak/MoonPay/Ramp), US-only, gambling, lending-only.

Return ONLY this JSON — no prose, no markdown:
{
  "contact": {
    "email": "...",
    "name": "...",
    "linkedin": "...",
    "twitter": "...",
    "phone": "...",
    "discord": "...",
    "has_contact_form": true,
    "confidence": 0.0
  },
  "classification": {
    "tier": "TIER_1A",
    "reasoning": "...",
    "confidence": 0.0,
    "primary_market": "EU",
    "estimated_user_base": "Unknown",
    "regulatory_status": "Unknown",
    "stage": "Unknown",
    "key_angle": "...",
    "integration_complexity": "MEDIUM"
  }
}`;

    try {
      const message = await this.client.messages.create({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 900,
        messages: [{ role: 'user', content: prompt }],
      });

      const textBlock = message.content.find(b => b.type === 'text');
      if (!textBlock) return this.defaultAnalysis();

      const jsonMatch = textBlock.text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) return this.defaultAnalysis();

      const data = JSON.parse(jsonMatch[0]);

      const contact = data.contact || {};
      const cls = data.classification || {};

      return {
        contact: {
          email: contact.email && contact.email !== 'Not found' ? contact.email : null,
          name: contact.name && contact.name !== 'Not found' ? contact.name : null,
          linkedin: contact.linkedin && contact.linkedin !== 'Not found' ? contact.linkedin : null,
          twitter: contact.twitter && contact.twitter !== 'Not found' ? contact.twitter : null,
          phone: contact.phone && contact.phone !== 'Not found' ? contact.phone : null,
          discord: contact.discord && contact.discord !== 'Not found' ? contact.discord : null,
          has_contact_form: contact.has_contact_form || false,
          confidence: contact.confidence || 0.5,
        },
        classification: {
          tier: cls.tier || 'NOT_FIT',
          reasoning: cls.reasoning || '',
          confidence: cls.confidence || 0.5,
          primary_market: cls.primary_market || 'Unknown',
          estimated_user_base: cls.estimated_user_base || 'Unknown',
          regulatory_status: cls.regulatory_status || 'Unknown',
          stage: cls.stage || 'Unknown',
          key_angle: cls.key_angle || '',
          integration_complexity: cls.integration_complexity || 'MEDIUM',
        },
      };
    } catch (error) {
      console.error(`Analysis error for ${prospect.company_name}:`, error.message);
      return this.defaultAnalysis();
    }
  }

  defaultAnalysis() {
    return {
      contact: {
        email: null, name: null, linkedin: null, twitter: null,
        phone: null, discord: null, has_contact_form: false, confidence: 0.3,
      },
      classification: {
        tier: 'NOT_FIT',
        reasoning: 'Analysis failed — manual review required',
        confidence: 0.2,
        primary_market: 'Unknown',
        estimated_user_base: 'Unknown',
        regulatory_status: 'Unknown',
        stage: 'Unknown',
        key_angle: '',
        integration_complexity: 'HIGH',
      },
    };
  }

  scoreLikelihood(prospect, cls, contact) {
    let score = 50;

    const tierScores = {
      'TIER_1A': 25, 'TIER_1B': 25, 'TIER_1C': 20,
      'TIER_2A': 15, 'TIER_2B': 15,
      'TIER_3A': -10, 'TIER_3B': 0, 'TIER_3C': -20,
      'NOT_FIT': -50,
    };
    score += tierScores[cls.tier] || 0;

    if (cls.primary_market !== 'Americas') score += 10;

    if (contact.confidence > 0.8) score += 15;
    else if (contact.confidence > 0.6) score += 8;
    else if (contact.confidence < 0.4) score -= 10;

    if (cls.regulatory_status === 'FINMA licensed' || cls.regulatory_status === 'EU regulated') score += 5;
    if (cls.integration_complexity === 'HIGH') score -= 5;
    else if (cls.integration_complexity === 'LOW') score += 5;

    score += cls.confidence * 10;
    score = Math.max(0, Math.min(100, score));

    return { score: Math.round(score) };
  }

  checkRedFlags(prospect, cls) {
    const description = (prospect.description || '').toLowerCase();
    const website = (prospect.website || '').toLowerCase();

    const us_exposure =
      description.includes('us-based') || description.includes('united states') ||
      website.includes('.us') || description.includes('us only');

    const regulatory_risk =
      cls.regulatory_status === 'Unknown' ||
      cls.regulatory_status === 'Pending' ||
      cls.tier === 'NOT_FIT';

    return { us_exposure, regulatory_risk };
  }

  generateRecommendation(tier, likelihood, contact) {
    const recommendations = {
      'TIER_1A': 'High priority: Email partnerships manager + LinkedIn message',
      'TIER_1B': 'High priority: Email partnerships team + direct call if phone available',
      'TIER_1C': 'Medium-high priority: Email + verify regulatory status',
      'TIER_2A': 'Medium priority: Email partnerships + schedule demo',
      'TIER_2B': 'Medium priority: Email partnerships + RWA specialist outreach',
      'TIER_3A': 'Low priority: Email if Tier 1 outreach complete',
      'TIER_3B': 'Low priority: Monitor for growth; email if contacts expand',
      'TIER_3C': 'Skip: Do not contact',
      'NOT_FIT': 'Do not contact: Direct competitor or out of scope',
    };

    const base = recommendations[tier] || 'Manual review required';

    if (likelihood.score < 60) return `${base} (Low confidence — verify first)`;
    if (contact.confidence < 0.7) return `${base} (Verify contact info first)`;
    if (likelihood.score > 85) return `${base} (PRIORITY)`;
    return base;
  }
}

module.exports = LeadProcessor;
