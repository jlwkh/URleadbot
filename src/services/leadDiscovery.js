const Anthropic = require('@anthropic-ai/sdk');

const KNOWLEDGE_SYSTEM_PROMPT = `You are a B2B sales researcher for UR Banking, a Swiss-regulated fintech that provides IBAN accounts, SEPA/SWIFT rails, debit cards, and fiat on/off-ramp APIs to crypto and web3 companies.

Your task: list real, operational crypto/web3 companies that would benefit from integrating UR's services. Return results as a valid JSON array only — no prose, no markdown fences.`;

const WEB_SEARCH_SYSTEM_PROMPT = `You are a B2B sales researcher for UR Banking, a Swiss-regulated fintech that provides IBAN accounts, SEPA/SWIFT rails, debit cards, and fiat on/off-ramp APIs to crypto and web3 companies.

Your task: use web search to find real, operational crypto/web3 companies that would benefit from integrating UR's services. Always search before answering. Return results as a valid JSON array only — no prose, no markdown fences.`;

// 26 queries spread across all ICP tiers and geographies
const SEARCH_QUERIES = [
  // Tier 1A — Self-custody / non-custodial wallets
  'non-custodial crypto wallet mobile app Europe 2025 fiat on-ramp',
  'self-custody bitcoin ethereum wallet hardware device SEPA',
  'web3 browser extension wallet DeFi fiat on-ramp -Metamask -Phantom',
  'crypto wallet app SEPA IBAN withdrawal Europe Asia -Coinbase -Trust',

  // Tier 1B — CEX & large platforms outside US
  'crypto exchange European regulated fiat card withdrawal 2024 2025',
  'cryptocurrency exchange Singapore licensed MAS fiat onramp 2025',
  'crypto exchange UAE Dubai DIFC ADGM licensed 2025',
  'crypto trading platform Series B C funding non-US 2025',

  // Tier 1C — Cross-border payment / fiat rails
  'stablecoin B2B payment infrastructure SEPA SWIFT API startup',
  'crypto cross-border remittance stablecoin corridor platform',
  'blockchain fiat settlement infrastructure API fintech startup 2025',

  // Tier 2A — Custody building neobank
  'crypto custody platform adding debit card IBAN product 2024 2025',
  'crypto neobank custody retail banking product launch Europe Asia',

  // Tier 2B — Institutional / RWA
  'real world assets tokenization platform regulated Europe 2025',
  'institutional crypto custody multi-currency settlement platform',
  'tokenized bonds real estate on-chain platform KYC compliance',

  // Tier 3A — DeFi with fiat needs
  'DeFi protocol fiat off-ramp integration partnership 2024 2025',
  'decentralized finance yield app fiat withdrawal banking integration',

  // Tier 3B — Web3 payroll / treasury
  'web3 crypto payroll stablecoin salary payment infrastructure',
  'corporate crypto treasury stablecoin management API 2025',

  // Regional — SEA
  'Southeast Asia licensed crypto wallet exchange app Thailand Indonesia Vietnam',

  // Regional — Africa
  'Africa crypto mobile money stablecoin remittance platform 2025',

  // Regional — LatAm
  'Latin America crypto dollar stablecoin savings remittance app',

  // Regional — MENA
  'MENA Middle East crypto exchange wallet regulated 2024 2025',

  // Gaming / NFT
  'web3 gaming wallet NFT marketplace fiat on-ramp withdrawal',

  // Recent growth signal
  'crypto fintech Series B funding 2025 fiat banking integration',
];

const RESULT_PROMPT_SUFFIX = `
Find 5-10 real, operational companies. Exclude these well-known names (already in our database): Wise, Revolut, Stripe, Transak, MoonPay, Ramp, Coinbase, Binance, Kraken, MetaMask. Exclude US-only or gambling companies.

Return ONLY a JSON array — no prose, no markdown, no code fences:
[
  {
    "company_name": "Exact legal/brand name",
    "description": "1-2 sentences: what they do and who their users are",
    "website": "https://...",
    "key_signals": ["signal1", "signal2"]
  }
]`;

class LeadDiscovery {
  constructor(apiKey) {
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY is not set. Please configure it in your Railway environment variables.');
    }
    this.apiKey = apiKey;

    // Client with web search beta header (only used when ENABLE_WEB_SEARCH=true)
    this.clientWithSearch = new Anthropic({
      apiKey,
      defaultHeaders: {
        'anthropic-beta': 'web-search-2025-03-05',
      },
    });

    // Plain client — used for knowledge-only mode (default, much cheaper)
    this.clientKnowledge = new Anthropic({ apiKey });

    // Web search is expensive (~$1-2/query including search infra costs).
    // Enable only when you want fresh real-time results. Default: off.
    this.webSearchAvailable = process.env.ENABLE_WEB_SEARCH === 'true';
  }

  async executeSearchBatch() {
    let allProspects = [];
    const seenInBatch = new Set();

    for (const query of SEARCH_QUERIES) {
      try {
        console.log(`Executing search: "${query}"`);
        const prospects = await this.executeSearch(query);

        // Intra-batch deduplication
        for (const p of prospects) {
          const key = p.company_name.toLowerCase().trim();
          if (key && !seenInBatch.has(key)) {
            seenInBatch.add(key);
            allProspects.push(p);
          }
        }

        console.log(`  → found ${prospects.length} prospects (batch total: ${allProspects.length})`);
        await new Promise(resolve => setTimeout(resolve, 1500));
      } catch (error) {
        console.error(`Error executing search "${query}":`, error.message);
      }
    }

    return allProspects;
  }

  async executeSearch(query) {
    // Try web search first (if still believed to be available)
    if (this.webSearchAvailable) {
      try {
        const message = await this.clientWithSearch.messages.create({
          model: 'claude-haiku-4-5-20251001',
          max_tokens: 1200,
          system: WEB_SEARCH_SYSTEM_PROMPT,
          tools: [{ type: 'web_search_20250305', name: 'web_search' }],
          messages: [{
            role: 'user',
            content: `Search the web for crypto/web3 companies matching: "${query}"${RESULT_PROMPT_SUFFIX}`,
          }],
        });
        return this.parseDiscoveryResponse(message);
      } catch (error) {
        if (this.isAuthError(error)) {
          console.warn('Web search unavailable (auth error) — falling back to knowledge mode for all remaining queries.');
          this.webSearchAvailable = false;
          // fall through to knowledge fallback below
        } else {
          console.error(`Discovery search error for "${query}":`, error.message);
          return [];
        }
      }
    }

    // Knowledge fallback — uses Claude's training data, no web search tool
    return this.executeKnowledgeSearch(query);
  }

  isAuthError(error) {
    const msg = (error.message || '').toLowerCase();
    return (
      error.status === 401 ||
      msg.includes('invalid x-api-key') ||
      msg.includes('authentication_error') ||
      msg.includes('invalid authentication')
    );
  }

  async executeKnowledgeSearch(query) {
    try {
      const message = await this.clientKnowledge.messages.create({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 1200,
        system: KNOWLEDGE_SYSTEM_PROMPT,
        messages: [{
          role: 'user',
          content: `List crypto/web3 companies from your knowledge that match: "${query}"${RESULT_PROMPT_SUFFIX}`,
        }],
      });
      return this.parseDiscoveryResponse(message);
    } catch (error) {
      console.error(`Knowledge search error for "${query}":`, error.message);
      return [];
    }
  }

  parseDiscoveryResponse(message) {
    // With web_search_20250305, content has tool_use + tool_result + text blocks.
    // We want the LAST text block — Claude's final JSON output.
    const textBlocks = message.content.filter(block => block.type === 'text');

    if (!textBlocks.length) {
      console.warn('No text block found in response');
      return [];
    }

    const text = textBlocks[textBlocks.length - 1].text;

    // Strategy 1: bare JSON array
    const arrayMatch = text.match(/\[[\s\S]*\]/);
    if (arrayMatch) {
      try {
        const data = JSON.parse(arrayMatch[0]);
        if (Array.isArray(data)) return this.normalizeProspects(data);
      } catch (_) {}
    }

    // Strategy 2: JSON array inside a code block
    const fenceMatch = text.match(/```(?:json)?\s*(\[[\s\S]*?\])\s*```/);
    if (fenceMatch) {
      try {
        const data = JSON.parse(fenceMatch[1]);
        if (Array.isArray(data)) return this.normalizeProspects(data);
      } catch (_) {}
    }

    // Strategy 3: extract individual company objects (graceful fallback)
    const objects = [];
    const objRegex = /\{[^{}]*"company_name"[\s\S]*?\}/g;
    let match;
    while ((match = objRegex.exec(text)) !== null) {
      try { objects.push(JSON.parse(match[0])); } catch (_) {}
    }
    if (objects.length > 0) return this.normalizeProspects(objects);

    console.warn('Could not parse any companies from response');
    return [];
  }

  normalizeProspects(data) {
    return data
      .map(item => ({
        company_name: (item.company_name || item.name || '').trim(),
        description: item.description || '',
        website: item.website || item.url || '',
        key_signals: Array.isArray(item.key_signals)
          ? item.key_signals
          : item.key_signals ? [item.key_signals] : [],
        source: 'web_search',
      }))
      .filter(item => item.company_name.length > 1);
  }
}

module.exports = LeadDiscovery;
