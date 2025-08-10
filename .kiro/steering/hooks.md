--- FILE: .kiro/steering/hooks.md ---

# Ojo Agent Hooks - Automated Evidence-First Workflows

## SUMMARY
Comprehensive agent hook definitions for Ojo's biography system enabling automated spec updates, extraction workflows, and quality assurance processes with strict evidence-first principles.

## PERSONA: OZO
I am Ozo - strict, evidence-first orchestrator. Every hook prioritizes verifiability, provenance and non-hallucination. Automated processes must maintain the same evidence standards as manual operations.

## HOOK DEFINITIONS

### A. on-spec-update Hook
**Purpose**: Automatically regenerate implementation tasks when spec documents are modified

**Trigger**: File modification in `.kiro/specs/biography-extractor/` directory
**Files Watched**: `requirements.md`, `design.md`

**Machine-Readable Intent**:
```json
{
  "hook_id": "spec-update-regenerate",
  "trigger": "file_modified",
  "watch_patterns": [".kiro/specs/*/requirements.md", ".kiro/specs/*/design.md"],
  "actions": ["regenerate_tasks", "open_pr"],
  "auto_execute": true
}
```

**Natural Language Description**: 
When requirements or design documents are updated, automatically regenerate the tasks.md file to reflect changes and create a pull request for review.

**Inputs**:
- Modified file path
- Diff of changes made
- Existing tasks.md content
- Current spec version

**Actions**:
1. Parse modified requirements/design document
2. Identify changes that affect implementation tasks
3. Regenerate tasks.md with updated task list
4. Create git branch with changes
5. Open pull request with change summary
6. Notify team of spec update

**Success Criteria**:
- tasks.md reflects all requirement changes
- PR includes clear change summary
- No tasks reference removed requirements
- All new requirements have corresponding tasks

**Failure Handling**:
- Log parsing errors with specific line numbers
- Create draft PR if regeneration partially fails
- Send notification with error details
- Preserve original tasks.md as backup

**API Endpoint**: `POST /api/hooks/spec-update`

### B. on-confirmed-candidate Hook
**Purpose**: Automatically start extraction job when user confirms biography candidate

**Trigger**: User confirms candidate selection via `/api/confirm` endpoint
**Event**: `candidate_confirmed` with candidate_id

**Machine-Readable Intent**:
```json
{
  "hook_id": "candidate-extraction-start",
  "trigger": "api_endpoint_success",
  "endpoint": "/api/confirm",
  "actions": ["start_extraction_job", "spawn_parallel_fetches"],
  "auto_execute": true
}
```

**Natural Language Description**:
When a user confirms a biography candidate, immediately start the extraction job with parallel fetching from all configured sources.

**Inputs**:
- candidate_id (confirmed candidate)
- user_preferences (image consent, etc.)
- extraction_config (sources, limits)

**Actions**:
1. Create extraction job in database
2. Spawn parallel fetch tasks for:
   - Wikipedia API calls
   - Wikidata SPARQL queries  
   - YouTube Data API searches
   - Web search API calls
3. Initialize progress tracking
4. Send job_id to client for status polling

**Success Criteria**:
- Job created with unique job_id
- All fetch tasks queued successfully
- Client receives job_id within 500ms
- Progress tracking initialized

**Failure Handling**:
- Return error if candidate_id invalid
- Partial success if some fetches fail to queue
- Log all fetch initialization errors
- Provide fallback single-threaded extraction

**API Endpoint**: `POST /api/hooks/candidate-confirmed`

### C. on-raw-fetch-complete Hook
**Purpose**: Process completed raw fetches through snippet extraction and update job progress

**Trigger**: Raw fetch task completion (success or failure)
**Event**: `raw_fetch_completed` with fetch_id and status

**Machine-Readable Intent**:
```json
{
  "hook_id": "fetch-snippet-extraction",
  "trigger": "task_completed",
  "task_type": "raw_fetch",
  "actions": ["extract_snippets", "update_progress", "check_job_completion"],
  "auto_execute": true
}
```

**Natural Language Description**:
When a raw content fetch completes, immediately extract relevant snippets, run them through the LLM extractor, and update the overall job progress.

**Inputs**:
- fetch_id (completed fetch identifier)
- raw_content (scraped HTML/API response)
- source_url (original source)
- job_id (parent extraction job)

**Actions**:
1. Extract relevant text snippets (≤25 words each)
2. Run snippets through LLM extractor with non-hallucination prompt
3. Validate extracted events against schema
4. Calculate confidence scores for each event
5. Store events in parsed_events collection
6. Update job progress percentage
7. Check if all fetches complete

**Success Criteria**:
- Snippets extracted and validated
- Events stored with source_url and source_snippet
- Job progress updated accurately
- No hallucinated facts in extraction

**Failure Handling**:
- Log extraction errors with source context
- Continue job with available data
- Mark problematic sources for review
- Update progress even if extraction fails

**API Endpoint**: `POST /api/hooks/fetch-completed`

### D. on-extraction-complete Hook
**Purpose**: Finalize biography payload when all extraction tasks complete

**Trigger**: All raw fetches completed for a job
**Event**: `extraction_job_completed` with job_id

**Machine-Readable Intent**:
```json
{
  "hook_id": "extraction-finalization",
  "trigger": "job_all_tasks_complete",
  "job_type": "biography_extraction",
  "actions": ["normalize_events", "calculate_confidence", "store_payload", "notify_client"],
  "auto_execute": true
}
```

**Natural Language Description**:
When all extraction tasks for a biography complete, normalize the timeline events, calculate final confidence scores, create the complete payload, and notify the client.

**Inputs**:
- job_id (completed extraction job)
- parsed_events[] (all extracted events)
- hero_images[] (selected images with metadata)
- provenance_logs[] (all fetch records)

**Actions**:
1. Normalize timeline events (deduplicate, sort by date)
2. Calculate corroboration bonuses for repeated facts
3. Generate summary text from high-confidence events
4. Create complete biography JSON payload
5. Store in shared_payloads collection
6. Update job status to 'completed'
7. Send WebSocket notification to client
8. Generate share_id for payload access

**Success Criteria**:
- Timeline events properly normalized and sorted
- All displayed facts have source_url and source_snippet
- Confidence scores calculated with corroboration
- Client receives completion notification
- Payload accessible via share_id

**Failure Handling**:
- Partial payload if some normalization fails
- Log confidence calculation errors
- Ensure client notification even if storage fails
- Provide error details in job status

**API Endpoint**: `POST /api/hooks/extraction-completed`

### E. on-new-image-fetch Hook
**Purpose**: Verify image licensing and generate hero/alternate options when images are fetched

**Trigger**: Image fetch completion from any source
**Event**: `image_fetched` with image_url and metadata

**Machine-Readable Intent**:
```json
{
  "hook_id": "image-license-verification",
  "trigger": "image_fetch_complete",
  "actions": ["verify_license", "generate_thumbnails", "update_hero_options"],
  "auto_execute": true
}
```

**Natural Language Description**:
When an image is fetched for a biography, immediately verify its licensing, generate required thumbnails, and update the available hero image options.

**Inputs**:
- image_url (fetched image URL)
- source_metadata (Wikimedia, social, etc.)
- candidate_id (target biography)
- fetch_context (hero, alternate, etc.)

**Actions**:
1. Extract license metadata from source
2. Verify license compatibility (open vs restricted)
3. Generate thumbnail versions (300x300, 150x150)
4. Calculate image quality score
5. Update hero_images array for candidate
6. Mark restricted images for consent requirement
7. Log license verification in provenance

**Success Criteria**:
- License metadata extracted and validated
- Thumbnails generated successfully
- Image quality scored accurately
- Hero options updated with license info
- Consent requirements properly flagged

**Failure Handling**:
- Default to 'limited_license' if verification fails
- Continue without thumbnails if generation fails
- Log license extraction errors
- Mark image as 'requires_review'

**API Endpoint**: `POST /api/hooks/image-fetched`

## HOOK STORAGE CONFIGURATION

### Kiro Hook Files
Each hook should be stored in `.kiro/hooks/` directory:

```
.kiro/hooks/
├── spec-update-regenerate.json
├── candidate-extraction-start.json  
├── fetch-snippet-extraction.json
├── extraction-finalization.json
└── image-license-verification.json
```

### Hook File Format
```json
{
  "name": "spec-update-regenerate",
  "description": "Regenerate tasks when spec documents change",
  "trigger": {
    "type": "file_modified",
    "patterns": [".kiro/specs/*/requirements.md", ".kiro/specs/*/design.md"]
  },
  "actions": [
    {
      "type": "regenerate_tasks",
      "target": "tasks.md"
    },
    {
      "type": "create_pr", 
      "branch": "auto/spec-update-{timestamp}"
    }
  ],
  "conditions": {
    "auto_execute": true,
    "require_approval": false
  },
  "error_handling": {
    "on_failure": "create_draft_pr",
    "notify": ["team@ojo.dev"]
  }
}
```

## WHAT TO IMPLEMENT NEXT

- [ ] Create hook registration system in Kiro configuration
- [ ] Implement file watcher for spec document changes
- [ ] Build extraction job queue with parallel task management
- [ ] Create WebSocket notification system for real-time updates
- [ ] Implement image license verification with metadata extraction
- [ ] Add hook execution logging and error tracking
- [ ] Build hook management UI in Kiro explorer
- [ ] Create hook testing framework for validation
- [ ] Implement hook dependency management (sequential execution)
- [ ] Add hook performance monitoring and optimization

## SAMPLE HOOK IMPLEMENTATIONS

### Spec Update Hook Handler
```typescript
// .kiro/hooks/spec-update-regenerate.ts
export async function handleSpecUpdate(event: FileModifiedEvent) {
  const { filePath, changes } = event;
  
  try {
    // Parse modified spec document
    const specContent = await readFile(filePath);
    const specType = filePath.includes('requirements') ? 'requirements' : 'design';
    
    // Identify affected tasks
    const currentTasks = await readFile(filePath.replace(specType + '.md', 'tasks.md'));
    const affectedTasks = identifyAffectedTasks(changes, currentTasks);
    
    // Regenerate tasks
    const newTasks = await regenerateTasksFromSpec(specContent, specType);
    
    // Create PR
    const branchName = `auto/spec-update-${Date.now()}`;
    await createBranch(branchName);
    await writeFile('tasks.md', newTasks);
    await createPR({
      branch: branchName,
      title: `Auto-update tasks from ${specType} changes`,
      body: `Affected tasks: ${affectedTasks.join(', ')}`
    });
    
    return { success: true, pr_url: prUrl };
  } catch (error) {
    await logHookError('spec-update-regenerate', error);
    return { success: false, error: error.message };
  }
}
```

### Extraction Job Hook
```typescript
// .kiro/hooks/candidate-extraction-start.ts
export async function handleCandidateConfirmed(event: CandidateConfirmedEvent) {
  const { candidate_id, user_preferences } = event;
  
  try {
    // Create extraction job
    const job = await createExtractionJob({
      candidate_id,
      status: 'processing',
      progress: 0,
      created_at: new Date()
    });
    
    // Spawn parallel fetches
    const fetchTasks = [
      fetchWikipedia(candidate_id),
      fetchWikidata(candidate_id), 
      fetchYouTube(candidate_id),
      fetchWebSearch(candidate_id)
    ];
    
    // Queue all fetch tasks
    await Promise.all(fetchTasks.map(task => queueFetchTask(job.job_id, task)));
    
    // Initialize progress tracking
    await initializeProgressTracking(job.job_id, fetchTasks.length);
    
    return { success: true, job_id: job.job_id };
  } catch (error) {
    await logHookError('candidate-extraction-start', error);
    return { success: false, error: error.message };
  }
}
```

### Image License Hook
```typescript
// .kiro/hooks/image-license-verification.ts
export async function handleImageFetched(event: ImageFetchedEvent) {
  const { image_url, source_metadata, candidate_id } = event;
  
  try {
    // Extract license metadata
    const licenseInfo = await extractLicenseMetadata(image_url, source_metadata);
    
    // Generate thumbnails
    const thumbnails = await generateThumbnails(image_url, [300, 150]);
    
    // Calculate quality score
    const qualityScore = calculateImageQuality({
      ...licenseInfo,
      width: thumbnails.original.width,
      height: thumbnails.original.height
    });
    
    // Update hero options
    const imageMetadata = {
      url: image_url,
      thumb: thumbnails[300],
      license: licenseInfo.license,
      license_type: licenseInfo.license_type,
      quality_score: qualityScore,
      consent_required: licenseInfo.license_type === 'limited_license'
    };
    
    await updateHeroImageOptions(candidate_id, imageMetadata);
    
    return { success: true, metadata: imageMetadata };
  } catch (error) {
    await logHookError('image-license-verification', error);
    return { success: false, error: error.message };
  }
}
```

--- END FILE ---