const Anthropic = require('@anthropic-ai/sdk');

class LeadDiscovery {
  constructor(apiKey) {
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY is not set. Please configure it in your Railway environment variables.');
    }
    this.client = new Anthropic({
      apiKey,
      defaultHeaders: {
        'anthropic-beta': 'web-search-2025-03-05',
      },
    });
  }

  async executeSearchBatch() {
    const queries = [
      "crypto exchange custody neobank debit card -US",
      "crypto wallet SEPA IBAN fiat rails Europe Asia",
      "DeFi DEX fiat off-ramp infrastructure 2024 2025 2026",
      "institutional crypto custody European regulated",
      "web3 payroll stablecoin infrastructure Ethereum Arbitrum",
      "RWA real world assets compliance infrastructure"
    ];

    let allProspects = [];

    for (const query of queries) {
      try {
        console.log(`Executing search: "${query}"`);
        const prospects = await this.executeSearch(query);
        allProspects = allProspects.concat(prospects);
        // Add delay between searches to avoid rate limits
        await new Promise(resolve => setTimeout(resolve, 1000));
      } catch (error) {
        console.error(`Error executing search "${query}":`, error.message);
      }
    }

    return allProspects;
  }

  async executeSearch(query) {
    try {
      const message = await this.client.messages.create({
        model: "claude-opus-4-6",
        max_tokens: 2000,
        tools: [
          {
            type: "web_search_20250305", // Fixed: was "web_search"
            name: "web_search"
          }
        ],
        messages: [
          {
            role: "user",
            content: `Search for crypto/web3 companies matching this query: "${query}"
            
Return a JSON array with these companies found. For each, extract:
- company_name (exact legal name)
- description (1-2 sentences about what they do)
- website (main URL)
- key_signals (why they match this query - e.g., "self-custody wallet", "CEX", "fiat rails", etc.)

Focus on real, operational companies (not abandoned or pre-launch projects).
Exclude: Wise, Revolut, Stripe, Transak, MoonPay, Ramp (direct competitors).
Exclude: Gambling-focused, US-only companies.

Return ONLY valid JSON array. No markdown, no explanation.`
          }
        ]
      });

      // Extract search results and parse
      const prospects = this.parseDiscoveryResponse(message);
      return prospects;

    } catch (error) {
      console.error(`Discovery search error for "${query}":`, error.message);
      return [];
    }
  }

  parseDiscoveryResponse(message) {
    // Find text content block in response
    const textBlock = message.content.find(block => block.type === 'text');
    
    if (!textBlock) return [];

    try {
      // Extract JSON from response (handle markdown code blocks)
      let jsonStr = textBlock.text;
      const jsonMatch = jsonStr.match(/\[[\s\S]*\]/);
      
      if (!jsonMatch) return [];

      const data = JSON.parse(jsonMatch[0]);
      
      // Validate and normalize
      return Array.isArray(data) ?
        data.map(item => ({
          company_name: item.company_name || item.name || '',
          description: item.description || '',
          website: item.website || item.url || '',
          key_signals: item.key_signals || item.signals || [],
          source: 'web_search'
        })).filter(item => item.company_name) : [];

    } catch (error) {
      console.error('Error parsing discovery response:', error.message);
      return [];
    }
  }
}

module.exports = LeadDiscovery;
