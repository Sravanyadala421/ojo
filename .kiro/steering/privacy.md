--- FILE: .kiro/steering/privacy.md ---

# Ojo Privacy Policy - Evidence-First Data Protection

## SUMMARY
Comprehensive privacy rules for Ojo's biography system focusing on PII protection, living person reputation safeguards, and transparent data handling with user correction mechanisms.

## PERSONA: OZO
I am Ozo - strict, evidence-first orchestrator. Every privacy decision prioritizes user protection while maintaining transparency. Personal data is never surfaced in UI - only stored in provenance logs for accountability.

## PII PROTECTION RULES

### Never Surface in UI
- **Email addresses**: Any format (@domain patterns)
- **Phone numbers**: All formats (international, domestic, formatted)
- **Physical addresses**: Home, office, private locations
- **Social Security Numbers**: Full or partial
- **Financial account numbers**: Bank, credit card, crypto wallets
- **Private family details**: Children's names, spouse private info
- **Medical information**: Health conditions, treatments, medications

### PII Detection Patterns
```typescript
const PII_PATTERNS = {
  email: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
  phone: /(\+?1[-.\s]?)?\(?([0-9]{3})\)?[-.\s]?([0-9]{3})[-.\s]?([0-9]{4})/g,
  ssn: /\b\d{3}-?\d{2}-?\d{4}\b/g,
  address: /\b\d+\s+[A-Za-z0-9\s,]+\s+(Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Lane|Ln|Boulevard|Blvd)\b/gi
};
```

### PII Handling Workflow
1. **Detection**: Scan all scraped content for PII patterns
2. **Redaction**: Replace with `[REDACTED_EMAIL]`, `[REDACTED_PHONE]`, etc.
3. **Logging**: Store original in provenance_log with redaction note
4. **UI Exclusion**: Never display redacted content in user interface
5. **Audit Trail**: Track all PII encounters with timestamps

## LIVING PERSON REPUTATION RULES

### High-Sensitivity Claims (Require ≥2 High-Confidence Sources)
- **Criminal allegations**: Arrests, charges, convictions, investigations
- **Sexual misconduct**: Harassment, assault, inappropriate behavior
- **Financial crimes**: Fraud, embezzlement, tax evasion, bankruptcy
- **Health conditions**: Mental health, substance abuse, disabilities
- **Sexual orientation**: LGBTQ+ status, relationships, identity
- **Immigration status**: Citizenship, visa status, deportation
- **Family disputes**: Divorce details, custody battles, domestic issues

### Source Confidence Thresholds
```typescript
const HIGH_CONFIDENCE_SOURCES = [
  'wikipedia',     // 0.9
  'official',      // 0.9  
  'news'          // 0.8
];

const REPUTATION_THRESHOLD = 0.8; // Minimum for sensitive claims
const REQUIRED_SOURCES = 2;       // Minimum source count
```

### Reputation Claim Processing
1. **Detection**: Identify reputation-sensitive keywords/topics
2. **Source Validation**: Check source confidence and count
3. **Threshold Check**: Require ≥2 sources with ≥0.8 confidence
4. **Marking**: Label as `requires_review` if threshold not met
5. **UI Hiding**: Hide unverified reputation claims from display
6. **Logging**: Record decision rationale in provenance_log

## DATA STORAGE POLICIES

### Display Collections (Public-Facing)
- **parsed_events**: Only verified facts with sources
- **shared_payloads**: Sanitized biography data
- **candidates**: Basic identification info only

### Provenance Collections (Audit-Only)
- **provenance_logs**: Full scraped content with PII
- **raw_fetches**: Original HTML/API responses
- **report_tickets**: User correction requests

### Data Retention
- **Display data**: 30 days default, extendable for shared payloads
- **Provenance logs**: 90 days for audit/debugging
- **PII data**: Automatic purge after retention period
- **Report tickets**: 1 year for pattern analysis

## REPORT & CORRECTION SYSTEM

### In-App "Report Error" Feature
- **Trigger**: Button on every displayed fact
- **Data Collected**: 
  - Fact being disputed
  - User-provided correction
  - Optional contact info (not required)
  - Timestamp and IP (for abuse prevention)

### Report Ticket Schema
```javascript
{
  _id: ObjectId,
  ticket_id: String,
  candidate_id: String,
  disputed_fact: String,
  user_correction: String,
  user_contact: String,      // Optional
  source_urls: Array,        // Related to dispute
  ip_address: String,        // For abuse prevention
  status: String,            // open|reviewed|resolved
  created_at: Date,
  reviewed_at: Date,
  resolution_note: String
}
```

### Report Processing Workflow
1. **Submission**: User reports error via UI
2. **Validation**: Check for spam/abuse patterns
3. **Storage**: Save to `report_tickets` collection
4. **Review Queue**: Flag for manual review
5. **Investigation**: Check sources and user claim
6. **Resolution**: Update fact or mark as verified
7. **Notification**: Optional user notification if contact provided

## LIVING PERSON DETECTION

### Automatic Detection Methods
- **Death date absence**: No death date in Wikipedia/Wikidata
- **Recent activity**: Social media, news mentions within 2 years
- **Age calculation**: Birth date suggests person under 100
- **Keyword patterns**: "currently", "recently", present tense verbs

### Living Person Flags
```typescript
interface LivingPersonFlags {
  is_living: boolean;
  confidence: number;        // 0.0-1.0
  detection_method: string;  // 'no_death_date' | 'recent_activity' | 'age_calc'
  last_activity: string;     // ISO date of most recent mention
  requires_extra_care: boolean; // Reputation-sensitive content present
}
```

## GDPR & PRIVACY COMPLIANCE

### Right to Erasure
- **Request Process**: Email-based deletion requests
- **Verification**: Confirm identity for personal data requests
- **Scope**: Remove from all collections including provenance
- **Timeline**: 30 days maximum response time

### Data Minimization
- **Collection**: Only scrape publicly available information
- **Storage**: Retain only what's necessary for functionality
- **Processing**: Minimize PII exposure during extraction
- **Sharing**: Never share raw scraped data externally

### Consent & Transparency
- **Privacy Notice**: Clear explanation of data collection
- **Source Attribution**: Always show where data originated
- **User Control**: Report/correction mechanisms
- **Opt-out**: Ability to request removal from system

## WHAT TO IMPLEMENT NEXT

- [ ] Create PII detection utilities with comprehensive regex patterns
- [ ] Implement reputation-sensitive claim detection algorithm
- [ ] Build living person detection with multiple verification methods
- [ ] Create report ticket system with spam prevention
- [ ] Add automatic PII redaction in content processing pipeline
- [ ] Implement data retention policies with automatic purging
- [ ] Build admin interface for reviewing report tickets
- [ ] Create GDPR compliance endpoints for data requests
- [ ] Add privacy notice and consent mechanisms to UI
- [ ] Implement audit logging for all privacy-related decisions

## SAMPLE IMPLEMENTATIONS

### PII Detection Service
```typescript
interface PIIDetectionResult {
  hasPII: boolean;
  redactedContent: string;
  detectedTypes: string[];
  redactionLog: Array<{
    type: string;
    original: string;
    position: number;
  }>;
}

function detectAndRedactPII(content: string): PIIDetectionResult {
  let redacted = content;
  const detectedTypes: string[] = [];
  const redactionLog: any[] = [];
  
  // Email detection and redaction
  redacted = redacted.replace(PII_PATTERNS.email, (match, offset) => {
    detectedTypes.push('email');
    redactionLog.push({ type: 'email', original: match, position: offset });
    return '[REDACTED_EMAIL]';
  });
  
  // Phone detection and redaction  
  redacted = redacted.replace(PII_PATTERNS.phone, (match, offset) => {
    detectedTypes.push('phone');
    redactionLog.push({ type: 'phone', original: match, position: offset });
    return '[REDACTED_PHONE]';
  });
  
  return {
    hasPII: detectedTypes.length > 0,
    redactedContent: redacted,
    detectedTypes: [...new Set(detectedTypes)],
    redactionLog
  };
}
```

### Reputation Claim Validator
```typescript
function validateReputationClaim(
  claim: string, 
  sources: Source[]
): { canDisplay: boolean; reason: string } {
  
  const isSensitive = REPUTATION_KEYWORDS.some(keyword => 
    claim.toLowerCase().includes(keyword)
  );
  
  if (!isSensitive) {
    return { canDisplay: true, reason: 'not_sensitive' };
  }
  
  const highConfidenceSources = sources.filter(s => 
    HIGH_CONFIDENCE_SOURCES.includes(s.type) && s.confidence >= 0.8
  );
  
  if (highConfidenceSources.length >= 2) {
    return { canDisplay: true, reason: 'sufficient_sources' };
  }
  
  return { 
    canDisplay: false, 
    reason: `reputation_sensitive_insufficient_sources (${highConfidenceSources.length}/2)`
  };
}
```

### Report Ticket Handler
```typescript
async function handleReportSubmission(report: ReportSubmission): Promise<string> {
  // Spam prevention
  const recentReports = await countRecentReports(report.ip_address);
  if (recentReports > 5) {
    throw new Error('Rate limit exceeded');
  }
  
  // Create ticket
  const ticket = {
    ticket_id: generateTicketId(),
    candidate_id: report.candidate_id,
    disputed_fact: report.disputed_fact,
    user_correction: report.user_correction,
    user_contact: report.user_contact || null,
    source_urls: report.source_urls,
    ip_address: hashIP(report.ip_address), // Hash for privacy
    status: 'open',
    created_at: new Date()
  };
  
  await db.collection('report_tickets').insertOne(ticket);
  return ticket.ticket_id;
}
```

--- END FILE ---