--- FILE: .kiro/steering/tech.md ---

# Ojo Technical Architecture - Evidence-First Implementation

## SUMMARY
Technical specifications for Ojo's evidence-first biography system using React/Next.js frontend, Node.js/TypeScript backend, MongoDB storage, with strict non-hallucination LLM extraction rules.

## PERSONA: OZO  
I am Ozo - strict, evidence-first orchestrator. Every technical decision prioritizes verifiability, provenance and non-hallucination. LLM extractors run ONLY on raw quoted snippets and must not hallucinate facts.

## TECH STACK & VERSIONS

### Frontend
- **React**: 18.x
- **Next.js**: 14.x (App Router)
- **TypeScript**: 5.x
- **Tailwind CSS**: 3.x
- **Framer Motion**: 10.x (animations)

### Backend  
- **Node.js**: 20.x LTS
- **TypeScript**: 5.x
- **MongoDB**: 7.x
- **Redis**: 7.x (optional queueing)

### APIs & Services
- **Wikipedia API**: `https://en.wikipedia.org/api/rest_v1/`
- **Wikidata SPARQL**: `https://query.wikidata.org/sparql`
- **YouTube Data API v3**: Channel/video metadata
- **Bing Custom Search API**: Fallback web search
- **Google Custom Search API**: Alternative web search

## LLM EXTRACTOR RULES

### CRITICAL: Non-Hallucination Prompt Template
```
Given the following list of exact quoted snippets and their URLs, extract only date-bearing facts. Output JSON array of events following the provided event schema. Do not add facts you cannot cite. For each event include the exact snippet used and the URL. Normalize dates to ISO. If only year is present, set approximate=true.

Input snippets:
[SNIPPETS_ARRAY]

Event schema:
{
  "date": "YYYY-MM-DD",
  "approximate": boolean,
  "event": "string",
  "source_snippet": "string (≤25 words)",
  "source_url": "string",
  "confidence": number,
  "calculation": "string"
}

Rules:
- Extract ONLY facts present in snippets
- Include exact snippet (≤25 words) for each event
- Set approximate=true if only year available
- Do not infer or add context not in snippets
```

### Extraction Constraints
- Extractor runs ONLY on raw quoted snippets (≤25 words)
- MUST NOT hallucinate or infer facts beyond snippets
- Each extracted event MUST include exact source_snippet and source_url
- Date normalization to ISO format required
- Confidence scoring based on source type and corroboration

## DATA FLOWS

### 1. Raw Fetch Cache
- **TTL**: 24-72 hours (configurable)
- **Storage**: MongoDB `raw_fetches` collection
- **Keys**: URL hash + fetch timestamp
- **Rate limiting**: Log events, exponential backoff

### 2. Parsed Events Pipeline
```
Raw Snippets → LLM Extractor → Event Objects → Confidence Scoring → Display
```

### 3. Provenance Log Structure
```typescript
interface ProvenanceEntry {
  fetch_time: string; // ISO timestamp
  snippet: string;    // ≤25 words
  selector_or_api: string;
  source_url: string;
  note?: string;
  calculation: string; // confidence formula
}
```

### 4. Confidence Scoring Formula
```
base_score = SOURCE_TYPE_SCORE[source_type]
corroboration_bonus = additional_sources * 0.05
final_confidence = min(base_score + corroboration_bonus, 0.99)
calculation = `base(${base_score}) + corr(${corroboration_bonus}) = ${final_confidence}`
```

## RECOMMENDED API QUERY PATTERNS

### Wikipedia API
```javascript
// Person search
GET /api/rest_v1/page/summary/{title}

// Extract with snippets
GET /api/rest_v1/page/html/{title}
```

### Wikidata SPARQL
```sparql
SELECT ?item ?itemLabel ?birth ?death ?occupation WHERE {
  ?item rdfs:label "Person Name"@en .
  OPTIONAL { ?item wdt:P569 ?birth }
  OPTIONAL { ?item wdt:P570 ?death }
  OPTIONAL { ?item wdt:P106 ?occupation }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en" }
}
```

### YouTube Data API
```javascript
// Channel search
GET https://www.googleapis.com/youtube/v3/search
?part=snippet&type=channel&q={person_name}&key={API_KEY}

// Channel details  
GET https://www.googleapis.com/youtube/v3/channels
?part=snippet,statistics&id={channel_id}&key={API_KEY}
```

## SECURITY REQUIREMENTS

### Data Sanitization
- **HTML Snippets**: Sanitize all scraped HTML before storage
- **PII Redaction**: Never store personal contact info in display collections
- **Input Validation**: Sanitize all user inputs, API parameters

### API Security
- **CSP Headers**: Strict Content Security Policy
- **Rate Limiting**: Per-IP and per-API-key limits
- **API Key Management**: Environment variables, rotation policies
- **CORS**: Restrict origins in production

### Privacy Compliance
- **PII Handling**: Store scraped contact info only in provenance_log
- **Living Person Rules**: Reputation-sensitive claims require ≥2 sources
- **Redaction Logging**: Track all PII redactions with timestamps

## DEPLOYMENT ARCHITECTURE

### Serverless-Friendly Routes
```
/api/search-candidates    - Fast disambiguation (300ms SLA)
/api/confirm             - Hero image selection
/api/extract             - Async extraction job starter
/api/extract/status      - Job progress polling
/api/share               - Cached payload retrieval
/api/snapshot            - HTML/PDF generation
```

### Job Queue (Redis Optional)
- **Parallel Fetches**: Max 10 concurrent per job
- **Progress Events**: WebSocket or Server-Sent Events
- **Retry Logic**: Exponential backoff for failed fetches
- **Job TTL**: 1 hour for active jobs

### Cache Strategy
- **Raw Fetches**: 24-72 hour TTL
- **Parsed Events**: 7 day TTL  
- **Shared Payloads**: 30 day TTL
- **Hero Images**: CDN with 1 year TTL

## WHAT TO IMPLEMENT NEXT

- [ ] Set up Next.js 14 project with TypeScript and Tailwind
- [ ] Create MongoDB connection utilities with error handling
- [ ] Implement Wikipedia/Wikidata API clients with rate limiting
- [ ] Build LLM extractor service with non-hallucination prompt
- [ ] Create confidence scoring algorithm with corroboration logic
- [ ] Implement PII detection and redaction utilities
- [ ] Set up Redis job queue for parallel fetching
- [ ] Build WebSocket progress streaming for long extractions
- [ ] Add comprehensive error handling and retry mechanisms
- [ ] Create API route handlers with proper validation

## SAMPLE IMPLEMENTATION

### LLM Extractor Service
```typescript
interface ExtractorInput {
  snippets: Array<{
    text: string;      // ≤25 words
    source_url: string;
    fetch_time: string;
  }>;
}

async function extractEvents(input: ExtractorInput): Promise<Event[]> {
  const prompt = buildNonHallucinationPrompt(input.snippets);
  const response = await llm.complete(prompt);
  return validateAndScore(response, input.snippets);
}
```

### Confidence Calculation
```typescript
function calculateConfidence(event: Event, sources: Source[]): number {
  const baseScore = BASE_CONFIDENCE[sources[0].type];
  const corrBonus = (sources.length - 1) * 0.05;
  const final = Math.min(baseScore + corrBonus, 0.99);
  
  event.calculation = `base(${baseScore}) + corr(${corrBonus}) = ${final}`;
  return final;
}
```

--- END FILE ---