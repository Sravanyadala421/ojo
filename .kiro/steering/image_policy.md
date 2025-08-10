--- FILE: .kiro/steering/image_policy.md ---

# Ojo Image Policy - License-First Visual Content

## SUMMARY
Comprehensive image sourcing, licensing, and display policies for Ojo's biography system prioritizing open licenses, transparent attribution, and user consent for restricted content.

## PERSONA: OZO
I am Ozo - strict, evidence-first orchestrator. Every image decision prioritizes legal compliance and transparent licensing. No image displays without clear license metadata and user consent for restricted content.

## IMAGE SOURCE PRECEDENCE (Highest to Lowest Priority)

### 1. Wikimedia Commons (Preferred)
- **License Types**: CC0, CC-BY, CC-BY-SA, Public Domain
- **Metadata Required**: File page URL, exact license text, attribution requirements
- **Quality**: High-resolution preferred, multiple sizes available
- **API**: Wikimedia Commons API for metadata extraction

### 2. Official Website Photos
- **Sources**: Personal websites, company pages, university profiles
- **License**: Often "fair use" or explicit permission
- **Verification**: Check robots.txt, terms of service
- **Attribution**: Link back to original source

### 3. University/Company Pages  
- **Sources**: Faculty pages, employee directories, press kits
- **License**: Institutional use, often permissive
- **Quality**: Professional headshots, high quality
- **Attribution**: Institution name and source URL

### 4. Public Domain Archives
- **Sources**: Library of Congress, National Archives, historical collections
- **License**: Public domain, no restrictions
- **Quality**: Historical photos, may be lower resolution
- **Metadata**: Archive catalog numbers, dates

### 5. Social Media (Limited License)
- **Sources**: LinkedIn, Twitter/X, YouTube thumbnails
- **License**: Platform terms, limited use
- **Restrictions**: Require explicit user consent
- **Quality**: Variable, often lower resolution

## REQUIRED IMAGE METADATA SCHEMA

```typescript
interface ImageMetadata {
  url: string;              // Full resolution image URL
  thumb: string;            // Thumbnail URL (300x300 max)
  width: number;            // Original width in pixels
  height: number;           // Original height in pixels
  license: string;          // Human-readable license name
  license_url: string;      // URL to license text
  source_url: string;       // Original source/file page
  license_type: 'CC0' | 'CC-BY' | 'CC-BY-SA' | 'public-domain' | 'fair-use' | 'limited_license';
  attribution_required: boolean;
  attribution_text?: string; // Required attribution if needed
  file_page_url?: string;   // Wikimedia file page URL
  upload_date?: string;     // ISO date when image was uploaded
  photographer?: string;    // Original photographer/creator
  restrictions?: string[];  // Usage restrictions if any
}
```

## WIKIMEDIA COMMONS INTEGRATION

### API Endpoints
```javascript
// File info API
const fileInfoUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=File:${filename}&prop=imageinfo&iiprop=url|size|metadata|extmetadata&format=json`;

// Search API  
const searchUrl = `https://commons.wikimedia.org/w/api.php?action=query&list=search&srsearch=${personName}&srnamespace=6&format=json`;
```

### License Extraction
```typescript
function extractWikimediaLicense(imageInfo: any): ImageMetadata {
  const extMetadata = imageInfo.extmetadata;
  
  return {
    url: imageInfo.url,
    thumb: imageInfo.thumburl,
    width: imageInfo.width,
    height: imageInfo.height,
    license: extMetadata.LicenseShortName?.value || 'Unknown',
    license_url: extMetadata.LicenseUrl?.value || '',
    source_url: `https://commons.wikimedia.org/wiki/File:${imageInfo.title}`,
    license_type: mapLicenseType(extMetadata.LicenseShortName?.value),
    attribution_required: requiresAttribution(extMetadata.LicenseShortName?.value),
    attribution_text: buildAttributionText(extMetadata),
    file_page_url: `https://commons.wikimedia.org/wiki/File:${imageInfo.title}`,
    photographer: extMetadata.Artist?.value,
    upload_date: extMetadata.DateTimeOriginal?.value
  };
}
```

### Required Wikimedia Storage
- **Exact license snippet**: Store full license text from file page
- **File page URL**: Direct link to Wikimedia file page  
- **Attribution requirements**: Specific text if CC-BY or CC-BY-SA
- **Upload metadata**: Date, photographer, description

## UI DISPLAY REQUIREMENTS

### License Badge Overlay
- **Position**: Bottom-right corner of image
- **Content**: License type (CC0, CC-BY, etc.) with icon
- **Clickable**: Links to license explanation
- **Styling**: Semi-transparent, readable on all backgrounds

### "Show Sources" Link
- **Trigger**: Click on license badge or dedicated button
- **Modal Content**:
  - Original source URL
  - License full text
  - Attribution requirements
  - Photographer/creator credit
  - Upload date and metadata

### Limited License Consent
```typescript
interface ConsentModal {
  trigger: 'limited_license' | 'social_media';
  message: string;
  image_preview: string;    // Blurred or low-res preview
  consent_text: string;     // "I understand this image has limited licensing"
  source_info: ImageMetadata;
  actions: ['accept', 'decline', 'find_alternative'];
}
```

## LICENSE TYPE MAPPING

### Open Licenses (Auto-Display)
```typescript
const OPEN_LICENSES = {
  'CC0': {
    display_name: 'Public Domain',
    attribution_required: false,
    commercial_use: true,
    modifications: true
  },
  'CC-BY': {
    display_name: 'Creative Commons Attribution',
    attribution_required: true,
    commercial_use: true,
    modifications: true
  },
  'CC-BY-SA': {
    display_name: 'Creative Commons Attribution-ShareAlike',
    attribution_required: true,
    commercial_use: true,
    modifications: true
  },
  'public-domain': {
    display_name: 'Public Domain',
    attribution_required: false,
    commercial_use: true,
    modifications: true
  }
};
```

### Restricted Licenses (Require Consent)
```typescript
const RESTRICTED_LICENSES = {
  'fair-use': {
    display_name: 'Fair Use',
    attribution_required: true,
    commercial_use: false,
    modifications: false,
    consent_required: true
  },
  'limited_license': {
    display_name: 'Limited License',
    attribution_required: true,
    commercial_use: false,
    modifications: false,
    consent_required: true
  }
};
```

## IMAGE QUALITY STANDARDS

### Resolution Requirements
- **Hero Image**: Minimum 400x400px, prefer 800x800px
- **Thumbnails**: 300x300px maximum
- **Aspect Ratio**: Square preferred, 4:3 acceptable
- **File Size**: Under 2MB for hero, under 500KB for thumbnails

### Quality Scoring
```typescript
function calculateImageQuality(metadata: ImageMetadata): number {
  let score = 0;
  
  // Resolution scoring (0-40 points)
  const minDimension = Math.min(metadata.width, metadata.height);
  if (minDimension >= 800) score += 40;
  else if (minDimension >= 400) score += 30;
  else if (minDimension >= 200) score += 20;
  else score += 10;
  
  // License scoring (0-30 points)
  if (metadata.license_type === 'CC0') score += 30;
  else if (metadata.license_type === 'CC-BY') score += 25;
  else if (metadata.license_type === 'public-domain') score += 30;
  else if (metadata.license_type === 'fair-use') score += 15;
  else score += 10;
  
  // Source scoring (0-30 points)
  if (metadata.source_url.includes('wikimedia.org')) score += 30;
  else if (metadata.source_url.includes('official')) score += 25;
  else if (metadata.source_url.includes('university')) score += 20;
  else score += 10;
  
  return Math.min(score, 100);
}
```

## SOCIAL MEDIA IMAGE HANDLING

### Platform-Specific Rules
```typescript
const SOCIAL_PLATFORM_RULES = {
  'linkedin.com': {
    license_type: 'limited_license',
    consent_message: 'This image is from LinkedIn and has limited licensing. Display for biographical purposes only.',
    attribution_format: 'Image from LinkedIn profile'
  },
  'twitter.com': {
    license_type: 'limited_license', 
    consent_message: 'This image is from Twitter/X and may have usage restrictions.',
    attribution_format: 'Image from Twitter/X profile'
  },
  'youtube.com': {
    license_type: 'limited_license',
    consent_message: 'This YouTube thumbnail may have copyright restrictions.',
    attribution_format: 'Thumbnail from YouTube'
  }
};
```

### Consent Flow
1. **Detection**: Identify social media source
2. **Preview**: Show blurred/low-res version
3. **Consent Modal**: Explain licensing limitations
4. **User Choice**: Accept, decline, or find alternative
5. **Storage**: Log consent decision with timestamp
6. **Display**: Show with license badge if accepted

## WHAT TO IMPLEMENT NEXT

- [ ] Create Wikimedia Commons API client with metadata extraction
- [ ] Build image quality scoring algorithm with resolution/license weighting
- [ ] Implement license badge overlay component with click-to-expand
- [ ] Create consent modal system for limited license images
- [ ] Add image metadata validation and storage schema
- [ ] Build attribution text generator for CC-BY requirements
- [ ] Implement social media image detection and consent flow
- [ ] Create image search prioritization based on license openness
- [ ] Add thumbnail generation and optimization pipeline
- [ ] Build "find alternative" feature for restricted images

## SAMPLE IMPLEMENTATIONS

### Wikimedia Image Search
```typescript
async function searchWikimediaImages(personName: string): Promise<ImageMetadata[]> {
  const searchQuery = `"${personName}" filetype:bitmap`;
  const searchUrl = `https://commons.wikimedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(searchQuery)}&srnamespace=6&format=json&srlimit=10`;
  
  const response = await fetch(searchUrl);
  const data = await response.json();
  
  const images: ImageMetadata[] = [];
  
  for (const result of data.query.search) {
    const fileInfo = await getWikimediaFileInfo(result.title);
    if (fileInfo) {
      images.push(extractWikimediaLicense(fileInfo));
    }
  }
  
  return images.sort((a, b) => calculateImageQuality(b) - calculateImageQuality(a));
}
```

### License Badge Component
```typescript
interface LicenseBadgeProps {
  metadata: ImageMetadata;
  onShowSources: () => void;
}

function LicenseBadge({ metadata, onShowSources }: LicenseBadgeProps) {
  const badgeColor = metadata.license_type === 'CC0' ? 'green' : 
                    metadata.license_type.startsWith('CC-') ? 'blue' : 'orange';
  
  return (
    <div className={`absolute bottom-2 right-2 bg-${badgeColor}-600 bg-opacity-80 text-white px-2 py-1 rounded text-xs cursor-pointer hover:bg-opacity-100`}
         onClick={onShowSources}>
      {metadata.license}
      <ExternalLinkIcon className="inline ml-1 w-3 h-3" />
    </div>
  );
}
```

### Consent Modal
```typescript
function ImageConsentModal({ metadata, onConsent }: ConsentModalProps) {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 max-w-md">
        <h3 className="text-lg font-semibold mb-4">Limited License Image</h3>
        
        <img src={metadata.thumb} alt="Preview" className="w-full h-48 object-cover rounded mb-4 filter blur-sm" />
        
        <p className="text-sm text-gray-600 mb-4">
          This image from {new URL(metadata.source_url).hostname} has limited licensing. 
          It can be displayed for biographical purposes but may have usage restrictions.
        </p>
        
        <div className="flex gap-3">
          <button onClick={() => onConsent(true)} 
                  className="bg-blue-600 text-white px-4 py-2 rounded">
            Display Image
          </button>
          <button onClick={() => onConsent(false)}
                  className="bg-gray-300 text-gray-700 px-4 py-2 rounded">
            Find Alternative
          </button>
        </div>
      </div>
    </div>
  );
}
```

--- END FILE ---