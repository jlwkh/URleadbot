const Anthropic = require('@anthropic-ai/sdk');

class LeadProcessor {
  constructor(apiKey) {
    this.client = new Anthropic({ apiKey: apiKey || process.env.ANTHROPIC_API_KEY });
    this.competitorList = new Set([
      'wise', 'revolut', 'stripe', 'transak', 'moonpay', 'ramp',
      'circle', 'paypal', 'square', 'skrill', 'neteller'
    ]);
    this.restrictedCountries = new Set([
      'united states', 'usa', 'us', 'russia', 'iran', 'north korea'
    ]);
    this.restrictedTransactionCountries = new Set([
      'algeria', 'angola', 'bahamas', 'barbados', 'belarus', 'myanmar',
      'cuba', 'eritrea', 'haiti', 'libya', 'mali', 'venezuela', 'yemen', 'zimbabwe'
    ]);
  }

  async process(prospect) {
    console.log(`Processing: ${prospect.company_name}`);

    // Step 1: Verify contact info
    const contactInfo = await this.verifyContactInfo(prospect);

    // Step 2: Classify ICP
    const icpClassification = await this.classifyICP(prospect);

    // Step 3: Score likelihood
    const likelihood = this.scoreLikelihood(
      prospect,
      icpClassification,
      contactInfo
    );

    // Step 4: Identify red flags
    const { us_exposure, regulatory_risk } = this.checkRedFlags(prospect, icpClassification);

    // Step 5: Generate recommendation
    const recommended_next_step = this.generateRecommendation(
      icpClassification.tier,
      likelihood,
      contactInfo
    );

    return {
      company_name: prospect.company_name,
      parent_company: prospect.parent_company || null,
      description: prospect.description,
      icp_tier: icpClassification.tier,
      icp_reasoning: icpClassification.reasoning,
      primary_email: contactInfo.email,
      contact_name: contactInfo.name,
      linkedin_url: contactInfo.linkedin,
      twitter_handle: contactInfo.twitter,
      website_contact_form: contactInfo.has_contact_form,
      phone: contactInfo.phone,
      discord_server: contactInfo.discord,
      primary_market: icpClassification.primary_market,
      estimated_user_base: icpClassification.estimated_user_base,
      regulatory_status: icpClassification.regulatory_status,
      company_stage: icpClassification.stage,
      key_integration_angle: icpClassification.key_angle,
      integration_complexity: icpClassification.integration_complexity,
      likelihood_score: likelihood.score,
      icp_confidence: icpClassification.confidence,
      contact_confidence: contactInfo.confidence,
      us_exposure,
      regulatory_risk,
      recommended_next_step,
      needs_manual_verification: likelihood.score < 60 || contactInfo.confidence < 0.7,
    };
  }

  async verifyContactInfo(prospect) {
    const prompt = `You have information about a crypto/web3 company:
Name: ${prospect.company_name}
Website: ${prospect.website}
Description: ${prospect.description}

Based on this, find the following contact information. Mark "Not found" if you cannot reliably determine it from public sources:
1. Primary business email (partnerships@, hello@, contact@, etc.)
2. Contact person name (CEO, BD lead, etc.)
3. LinkedIn company URL
4. Twitter/X handle
5. Phone number
6. Discord server URL
7. Has website contact form (yes/no)

Return ONLY a JSON object with these fields:
{
  "email": "...",
  "name": "...",
  "linkedin": "...",
  "twitter": "...",
  "phone": "...",
  "discord": "...",
  "has_contact_form": true/false,
  "confidence": 0.0-1.0
}

Do NOT hallucinate. If unsure, say "Not found". Confidence reflects data reliability (>0.7 is high confidence).`;

    try {
      const message = await this.client.messages.create({
        model: "claude-opus-4-6",
        max_tokens: 500,
        messages: [{ role: "user", content: prompt }]
      });

      const textBlock = message.content.find(block => block.type === 'text');
      if (!textBlock) return this.defaultContactInfo();

      const jsonMatch = textBlock.text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) return this.defaultContactInfo();

      const data = JSON.parse(jsonMatch[0]);
      return {
        email: data.email === 'Not found' ? null : data.email,
        name: data.name === 'Not found' ? null : data.name,
        linkedin: data.linkedin === 'Not found' ? null : data.linkedin,
        twitter: data.twitter === 'Not found' ? null : data.twitter,
        phone: data.phone === 'Not found' ? null : data.phone,
        discord: data.discord === 'Not found' ? null : data.discord,
        has_contact_form: data.has_contact_form || false,
        confidence: data.confidence || 0.5,
      };
    } catch (error) {
      console.error(`Contact verification error for ${prospect.company_name}:`, error.message);
      return this.defaultContactInfo();
    }
  }

  defaultContactInfo() {
    return {
      email: null,
      name: null,
      linkedin: null,
      twitter: null,
      phone: null,
      discord: null,
      has_contact_form: false,
      confidence: 0.3,
    };
  }

  async classifyICP(prospect) {
    const prompt = `Classify this crypto/web3 company into UR's ICP tiers.

Company: ${prospect.company_name}
Description: ${prospect.description}
Website: ${prospect.website}
Key signals: ${Array.isArray(prospect.key_signals) ? prospect.key_signals.join(', ') : prospect.key_signals}

UR ICP Tiers:

TIER 1A: Self-Custody Wallets (non-custodial)
- Non-custodial wallets (Coinbase Wallet, MetaMask, Ledger Live, Trust Wallet)
- Users manage own private keys; UR becomes fiat rail
- Integration complexity: LOW
- Key products: Fiat on/off-ramp, card, IBAN

TIER 1B: CEXs & Large Platforms with Own UI
- Exchanges/platforms that own their UX (Bybit, Kraken, Zoomex)
- Already KYC'd users; UR deepens product
- Integration complexity: MEDIUM
- Key products: Co-branded card, IBAN, FX conversion

TIER 1C: Non-US Infrastructure Players
- Cross-border payment, international corridors
- UR becomes banking backend
- Integration complexity: MEDIUM-HIGH
- Key products: SEPA/SWIFT/SIC rails, multi-currency IBAN

TIER 2A: Custody Platforms Building Neobank
- Custody → banking expansion (EthenaPay, OSL Pay)
- Building own UI; have KYC infrastructure
- Integration complexity: MEDIUM
- Key products: Card, IBAN, full banking suite

TIER 2B: Institutional/RWA Platforms
- Institutional custody, RWA, lending with KYC
- Need on-chain settlement + multi-currency
- Integration complexity: HIGH
- Key products: Cash tokens, on-chain settlement, identity NFT

TIER 3A: Pure DeFi Protocols
- DeFi protocols without user relationship (Aave, Uniswap)
- Limited integration; just off-ramp button
- Integration complexity: LOW-MEDIUM
- Key products: Off-ramp only

TIER 3B: Web3 Corporate/Payroll
- Payroll, treasury, compliance (Toku)
- Backend-heavy; limited product integration
- Integration complexity: MEDIUM-HIGH
- Key products: Stablecoin payroll, treasury management

TIER 3C: Pipes-Only Players (AVOID)
- Just want bulk IBAN/SEPA for in/out
- High tx volume = compliance risk
- Integration complexity: LOW
- Flag: Do NOT recommend

NOT_FIT: Never Contact
- Direct competitors (Wise, Revolut, Stripe, Transak, MoonPay, Ramp)
- US-based/US-only
- Gambling-focused, lending-only
- Regulatory status completely unknown

Based on the signals, classify this company. Return ONLY a JSON object:
{
  "tier": "TIER_1A" | "TIER_1B" | "TIER_1C" | "TIER_2A" | "TIER_2B" | "TIER_3A" | "TIER_3B" | "TIER_3C" | "NOT_FIT",
  "reasoning": "Why this tier? What specific signals?",
  "confidence": 0.0-1.0,
  "primary_market": "EU" | "APAC" | "Global" | "Americas" | "Other",
  "estimated_user_base": "1M+" | "100K-1M" | "10K-100K" | "<10K" | "Unknown",
  "regulatory_status": "FINMA licensed" | "EU regulated" | "Compliant" | "Pending" | "Unknown",
  "stage": "Seed" | "Series A" | "Series B" | "Series C" | "Growth" | "Public" | "Unknown",
  "key_angle": "Description of primary UR angle for this company",
  "integration_complexity": "LOW" | "MEDIUM" | "HIGH"
}`;

    try {
      const message = await this.client.messages.create({
        model: "claude-opus-4-6",
        max_tokens: 800,
        messages: [{ role: "user", content: prompt }]
      });

      const textBlock = message.content.find(block => block.type === 'text');
      if (!textBlock) return this.defaultICPClassification();

      const jsonMatch = textBlock.text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) return this.defaultICPClassification();

      const data = JSON.parse(jsonMatch[0]);
      return {
        tier: data.tier || 'NOT_FIT',
        reasoning: data.reasoning || '',
        confidence: data.confidence || 0.5,
        primary_market: data.primary_market || 'Unknown',
        estimated_user_base: data.estimated_user_base || 'Unknown',
        regulatory_status: data.regulatory_status || 'Unknown',
        stage: data.stage || 'Unknown',
        key_angle: data.key_angle || '',
        integration_complexity: data.integration_complexity || 'MEDIUM',
      };
    } catch (error) {
      console.error(`ICP classification error for ${prospect.company_name}:`, error.message);
      return this.defaultICPClassification();
    }
  }

  defaultICPClassification() {
    return {
      tier: 'NOT_FIT',
      reasoning: 'Classification failed - manual review required',
      confidence: 0.2,
      primary_market: 'Unknown',
      estimated_user_base: 'Unknown',
      regulatory_status: 'Unknown',
      stage: 'Unknown',
      key_angle: '',
      integration_complexity: 'HIGH',
    };
  }

  scoreLikelihood(prospect, icpClassification, contactInfo) {
    let score = 50; // Base score

    // Tier weighting
    const tierScores = {
      'TIER_1A': 25,
      'TIER_1B': 25,
      'TIER_1C': 20,
      'TIER_2A': 15,
      'TIER_2B': 15,
      'TIER_3A': -10,
      'TIER_3B': 0,
      'TIER_3C': -20,
      'NOT_FIT': -50,
    };
    score += tierScores[icpClassification.tier] || 0;

    // Geographic preference (non-US)
    if (icpClassification.primary_market !== 'Americas') {
      score += 10;
    }

    // Contact confidence boost
    if (contactInfo.confidence > 0.8) {
      score += 15;
    } else if (contactInfo.confidence > 0.6) {
      score += 8;
    } else if (contactInfo.confidence < 0.4) {
      score -= 10;
    }

    // Regulatory status boost
    if (icpClassification.regulatory_status === 'FINMA licensed' || 
        icpClassification.regulatory_status === 'EU regulated') {
      score += 5;
    }

    // Integration complexity penalty
    if (icpClassification.integration_complexity === 'HIGH') {
      score -= 5;
    } else if (icpClassification.integration_complexity === 'LOW') {
      score += 5;
    }

    // ICP confidence boost
    score += icpClassification.confidence * 10;

    // Clamp to 0-100
    score = Math.max(0, Math.min(100, score));

    return {
      score: Math.round(score),
      breakdown: {
        base: 50,
        tier_adjustment: tierScores[icpClassification.tier] || 0,
        geographic_adjustment: icpClassification.primary_market !== 'Americas' ? 10 : 0,
        contact_adjustment: contactInfo.confidence > 0.8 ? 15 : contactInfo.confidence > 0.6 ? 8 : -10,
      }
    };
  }

  checkRedFlags(prospect, icpClassification) {
    let us_exposure = false;
    let regulatory_risk = false;

    // Check description for US indicators
    const description = (prospect.description || '').toLowerCase();
    const website = (prospect.website || '').toLowerCase();

    if (description.includes('us-based') || description.includes('united states') ||
        website.includes('.us') || description.includes('us only') ||
        website.includes('us-focused')) {
      us_exposure = true;
    }

    // Check for regulatory risk
    if (icpClassification.regulatory_status === 'Unknown' ||
        icpClassification.regulatory_status === 'Pending' ||
        icpClassification.tier === 'NOT_FIT') {
      regulatory_risk = true;
    }

    return { us_exposure, regulatory_risk };
  }

  generateRecommendation(tier, likelihood, contactInfo) {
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

    const baseRec = recommendations[tier] || 'Manual review required';

    if (likelihood.score < 60) {
      return `${baseRec} (Low confidence - verify first)`;
    } else if (contactInfo.confidence < 0.7) {
      return `${baseRec} (Verify contact info first)`;
    } else if (likelihood.score > 85) {
      return `${baseRec} (PRIORITY)`;
    } else {
      return baseRec;
    }
  }
}

module.exports = LeadProcessor;
