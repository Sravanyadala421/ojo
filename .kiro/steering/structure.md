--- FILE: .kiro/steering/structure.md ---

# Ojo Repository Structure - Evidence-First Architecture

## SUMMARY
Complete repository layout, API contracts, MongoDB schemas, and JSON output formats for Ojo's evidence-first biography system with strict provenance tracking.

## PERSONA: OZO
I am Ozo - strict, evidence-first orchestrator. Every structural decision prioritizes verifiability, provenance and non-hallucination. All schemas enforce source_url and source_snippet requirements.

## REPOSITORY LAYOUT

```
ojo/
├── .kiro/                          # Kiro steering & specs (NOT gitignored)
│   ├── steering/
│   │   ├── product.md
│   │   ├── tech.md
│   │   ├── structure.md
│   │   ├── privacy.md
│   │   ├── image_policy.md
│   │   ├── hooks.md
│   │   └── config.json
│   └── specs/
│       └── biography-extractor/
├── src/
│   ├── pages/
│   │   ├── api/
│   │   │   ├── search-candidates.ts
│   │   │   ├── confirm.ts
│   │   │   ├── extract.ts
│   │   │   ├── extract/
│   │   │   │   └── status.ts
│   │   │   ├── share.ts
│   │   │   └── snapshot.ts
│   │   └── index.tsx
│   ├── lib/
│   │   ├── crawler/
│   │   │   ├── wikipedia.ts
│   │   │   ├── wikidata.ts
│   │   │   ├── youtube.ts
│   │   │   └── search.ts
│   │   ├── extractor/
│   │   │   ├── llm-extractor.ts
│   │   │   ├── confidence.ts
│   │   │   └── validator.ts
│   │   ├── db/
│   │   │   ├── mongodb.ts
│   │   │   └── redis.ts
│   │   └── utils/
│   │       ├── pii-detector.ts
│   │       └── sanitizer.ts
│   └── components/
│       ├── Hero.tsx
│       ├── Timeline.tsx
│       ├── Summary.tsx
│       └── SourceBadge.tsx
├── tests/
│   ├── api/
│   ├── lib/
│   └── components/
├── HOW_WE_USED_KIRO.md            # Hackathon requirement
└── README.md
```

## BACKEND API SPECIFICATION

### GET /api/search-candidates
**Purpose**: Return disambiguation candidates for person search

**Query Parameters**:
- `q` (required): Person name string

**Response** (200):
```json
{
  "candidates": [
    {
      "candidate_id": "string",
      "name": "string", 
      "descriptor": "string",
      "source_url": "string",
      "snippet": "string",
      "similarity_score": "number"
    }
  ]
}
```

### POST /api/confirm  
**Purpose**: Confirm candidate selection and return hero images

**Request Body**:
```json
{
  "candidate_id": "string"
}
```

**Response** (200):
```json
{
  "hero_images": [
    {
      "url": "string",
      "thumb": "string", 
      "width": "number",
      "height": "number",
      "license": "string",
      "license_url": "string",
      "source_url": "string",
      "license_type": "string"
    }
  ],
  "alternates": ["array of image objects"]
}
```

### POST /api/extract
**Purpose**: Start biography extraction job

**Request Body**:
```json
{
  "candidate_id": "string",
  "images_confirmed": "boolean"
}
```

**Response** (202):
```json
{
  "job_id": "string",
  "status": "processing",
  "estimated_time": "number"
}
```

### GET /api/extract/status
**Purpose**: Get extraction job progress

**Query Parameters**:
- `job_id` (required): Job identifier

**Response** (200):
```json
{
  "status": "processing|completed|failed",
  "progress": "number",
  "partial_payload": "object|null",
  "error": "string|null"
}
```

### GET /api/share
**Purpose**: Retrieve cached biography payload

**Query Parameters**:
- `id` (required): Shared payload identifier

**Response** (200): Full biography JSON (see schemas below)

### POST /api/snapshot
**Purpose**: Generate downloadable HTML/PDF

**Request Body**:
```json
{
  "payload_id": "string",
  "format": "html|pdf"
}
```

**Response** (200):
```json
{
  "download_url": "string",
  "expires_at": "string"
}
```

## MONGODB COLLECTIONS

### candidates
```javascript
{
  _id: ObjectId,
  candidate_id: String,
  name: String,
  descriptor: String,
  source_url: String,
  snippet: String,
  similarity_score: Number,
  created_at: Date
}
```

### raw_fetches  
```javascript
{
  _id: ObjectId,
  url_hash: String,
  url: String,
  content: String,
  fetch_time: Date,
  status_code: Number,
  headers: Object,
  ttl_expires: Date
}
```

### parsed_events
```javascript
{
  _id: ObjectId,
  candidate_id: String,
  date: String,        // ISO format
  approximate: Boolean,
  event: String,
  source_snippet: String,  // ≤25 words
  source_url: String,
  confidence: Number,
  calculation: String,
  created_at: Date
}
```

### provenance_logs
```javascript
{
  _id: ObjectId,
  candidate_id: String,
  fetch_time: String,      // ISO
  snippet: String,         // ≤25 words  
  selector_or_api: String,
  source_url: String,
  note: String,
  calculation: String,
  redacted_pii: Array,     // PII found and redacted
  created_at: Date
}
```

### jobs
```javascript
{
  _id: ObjectId,
  job_id: String,
  candidate_id: String,
  status: String,          // processing|completed|failed
  progress: Number,        // 0-100
  partial_payload: Object,
  error: String,
  created_at: Date,
  updated_at: Date,
  expires_at: Date
}
```

### shared_payloads
```javascript
{
  _id: ObjectId,
  share_id: String,
  candidate_id: String,
  payload: Object,         // Full biography JSON
  created_at: Date,
  expires_at: Date
}
```

## JSON SCHEMAS

### Top-Level Biography Output
```json
{
  "canonical": {
    "name": "string",
    "birth_date": "string|null",
    "death_date": "string|null", 
    "primary_occupation": "string",
    "nationality": "string|null"
  },
  "images": {
    "hero": {
      "url": "string",
      "thumb": "string",
      "width": "number", 
      "height": "number",
      "license": "string",
      "license_url": "string",
      "source_url": "string",
      "license_type": "string"
    },
    "alternates": ["array of image objects"]
  },
  "timeline": [
    {
      "date": "string",
      "approximate": "boolean",
      "event": "string", 
      "source_snippet": "string",
      "source_url": "string",
      "confidence": "number",
      "calculation": "string"
    }
  ],
  "summary": {
    "text": "string",
    "source_urls": ["array of strings"],
    "confidence": "number"
  },
  "metadata": {
    "extraction_time": "string",
    "total_sources": "number",
    "avg_confidence": "number",
    "living_person": "boolean"
  },
  "provenance_log": [
    {
      "fetch_time": "string",
      "snippet": "string", 
      "selector_or_api": "string",
      "source_url": "string",
      "note": "string",
      "calculation": "string"
    }
  ],
  "ui_hints": {
    "theme": "string",
    "accent_colors": ["array of strings"],
    "font": "string"
  },
  "notes": {
    "unverified_claims": ["array of strings"],
    "requires_review": ["array of strings"],
    "redacted_pii": "number"
  }
}
```

### Event Schema (Timeline Items)
```json
{
  "date": "string",           // YYYY-MM-DD ISO format
  "approximate": "boolean",   // true if only year available
  "event": "string",          // Event description
  "source_snippet": "string", // ≤25 words exact quote
  "source_url": "string",     // Source URL
  "confidence": "number",     // 0.0-0.99
  "calculation": "string"     // Confidence formula
}
```

### Provenance Log Entry Schema
```json
{
  "fetch_time": "string",        // ISO timestamp
  "snippet": "string",           // ≤25 words
  "selector_or_api": "string",   // CSS selector or API endpoint
  "source_url": "string",        // Original source
  "note": "string",              // Optional processing note
  "calculation": "string"        // Confidence calculation
}
```

## ERROR HANDLING & RETRY RULES

### API Error Responses
```json
{
  "error": "string",
  "code": "string", 
  "details": "object|null",
  "retry_after": "number|null"
}
```

### Retry Logic
- **Rate Limits**: Exponential backoff (1s, 2s, 4s, 8s)
- **Network Errors**: 3 retries with jitter
- **API Failures**: Log and continue with available data
- **LLM Extraction**: Single retry with modified prompt

### Validation Rules
- All displayed facts MUST have source_url and source_snippet
- source_snippet MUST be ≤25 words
- Confidence scores MUST be 0.0-0.99 range
- Dates MUST be ISO format or null
- Living person reputation claims MUST have ≥2 sources

## WHAT TO IMPLEMENT NEXT

- [ ] Create MongoDB connection with all collection schemas
- [ ] Implement API route handlers with proper validation
- [ ] Build candidate search with similarity scoring
- [ ] Create job queue system for async extraction
- [ ] Implement provenance logging with PII detection
- [ ] Add comprehensive error handling and retry logic
- [ ] Create JSON schema validation for all outputs
- [ ] Build progress streaming for extraction jobs
- [ ] Implement shared payload caching system
- [ ] Add snapshot generation for HTML/PDF exports

## SAMPLE API IMPLEMENTATION

### Search Candidates Route
```typescript
// pages/api/search-candidates.ts
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { q } = req.query;
  
  if (!q || typeof q !== 'string') {
    return res.status(400).json({ error: 'Query parameter required' });
  }
  
  const candidates = await searchCandidates(q);
  return res.json({ candidates });
}
```

### Extraction Job Status
```typescript
// pages/api/extract/status.ts  
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { job_id } = req.query;
  
  const job = await getJob(job_id as string);
  if (!job) {
    return res.status(404).json({ error: 'Job not found' });
  }
  
  return res.json({
    status: job.status,
    progress: job.progress,
    partial_payload: job.partial_payload,
    error: job.error
  });
}
```

--- END FILE ---