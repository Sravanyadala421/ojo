--- FILE: .kiro/steering/product.md ---

# Ojo Product Requirements - Evidence-First Biography Visualizer

## SUMMARY
Ojo is a single-page, glassmorphic, dark hacker-style biography visualizer that returns a verified, image-first, interactive timeline from birth to present for any person via text or voice input. Every displayed fact must have verifiable sources with exact snippets.

## PERSONA: OZO
I am Ozo - strict, evidence-first orchestrator. Every design decision prioritizes verifiability, provenance and non-hallucination. No fact displays without source_url and exact source_snippet (≤25 words). Unverified claims are labeled "unverified" with candidate sources listed.

## PRODUCT VISION
Create a hackathon-ready biography tool that surfaces only verifiable facts with transparent sourcing, optimized for speed and visual impact while maintaining strict evidence standards.

## HACKATHON CONSTRAINTS
- Repository MUST include `/.kiro` at root with steering and spec files for Devpost judge reproducibility
- `.kiro` directory MUST NOT be gitignored
- Include `HOW_WE_USED_KIRO.md` in repo root

## USER STORIES & ACCEPTANCE CRITERIA (EARS FORMAT)

### Story 1: Quick Person Lookup
**As a** researcher **I want** to input a person's name and get verified biographical facts **so that** I can quickly assess their background with confidence.

#### Acceptance Criteria
1. WHEN user enters person name THEN system SHALL return disambiguation candidates within 300ms
2. WHEN user selects candidate THEN system SHALL display hero image and summary within 5s
3. IF extraction takes >5s THEN system SHALL stream progress events to user
4. WHEN facts are displayed THEN each fact SHALL include source_url and source_snippet (≤25 words)

### Story 2: Evidence Verification
**As a** fact-checker **I want** to see exact sources for every claim **so that** I can verify information independently.

#### Acceptance Criteria
1. WHEN fact is displayed THEN system SHALL show "show sources" link with exact snippet
2. IF fact cannot be verified THEN system SHALL label as "unverified" with candidate sources
3. WHEN multiple sources exist THEN system SHALL display confidence score with calculation
4. IF living person reputation claim THEN system SHALL require ≥2 high-confidence sources

### Story 3: Image Licensing Transparency
**As a** content creator **I want** to see image licensing information **so that** I can use images appropriately.

#### Acceptance Criteria
1. WHEN image is displayed THEN system SHALL show license badge overlay
2. IF limited license image THEN system SHALL require user opt-in before display
3. WHEN Wikimedia image used THEN system SHALL store exact license snippet and file page URL
4. IF social media image THEN system SHALL label as `limited_license`

## UX CONSTRAINTS

### Layout Requirements
- Single-page application
- Hero image positioned top-left
- Summary positioned right of hero
- Interactive timeline positioned center
- Glassmorphic styling with blur, transparency, accent colors (#00f0ff, #00ff88)
- JetBrains Mono font family

### Performance SLAs
- Disambiguation results: ≤300ms (best-effort)
- Initial processing state: ≤5s if extraction >5s
- Progress events: real-time streaming
- Cache TTL: 24-72 hours (configurable)

## EVIDENCE & PRIVACY RULES

### Source Priority (Highest to Lowest)
1. Wikipedia/Wikidata/official pages
2. Major news outlets  
3. Public profiles (LinkedIn/Crunchbase/personal websites)
4. Technical/community posts (GitHub/Medium)
5. Social media (X/YouTube) - prefer APIs

### Evidence Requirements
- Every displayed fact MUST have ≥1 source_url and exact source_snippet (≤25 words)
- Unverified facts MUST be labeled "unverified" with candidate sources listed
- Living persons: reputation-sensitive claims require ≥2 high-confidence sources
- Base confidence scores: Wikipedia(0.9), Official(0.9), News(0.8), Profiles(0.75), Community(0.6), Social(0.5)
- Corroboration bonus: +0.05 per additional source (max 0.99)

### Privacy Constraints
- NO personal contact info (emails, phones, addresses) in UI
- Scraped PII stored only in provenance_log, excluded from display
- Reputation-sensitive claims for living persons marked and require high confidence
- In-app "report error" action for corrections

## WHAT TO IMPLEMENT NEXT

- [ ] Create disambiguation API endpoint returning 6 candidates with similarity scores
- [ ] Implement evidence extraction with exact snippet requirements  
- [ ] Build glassmorphic UI components with hero/summary/timeline layout
- [ ] Add image licensing verification and display system
- [ ] Create confidence scoring algorithm with corroboration bonuses
- [ ] Implement privacy filters for PII and reputation-sensitive content
- [ ] Add progress streaming for long-running extractions
- [ ] Build report/correction system for user feedback

## SAMPLE API CALLS

```bash
# Get disambiguation candidates
curl "http://localhost:3000/api/search-candidates?q=Elon%20Musk"

# Confirm candidate selection  
curl -X POST "http://localhost:3000/api/confirm" \
  -H "Content-Type: application/json" \
  -d '{"candidate_id": "elon_musk_tesla_ceo"}'

# Start extraction job
curl -X POST "http://localhost:3000/api/extract" \
  -H "Content-Type: application/json" \
  -d '{"candidate_id": "elon_musk_tesla_ceo", "images_confirmed": true}'
```

--- END FILE ---