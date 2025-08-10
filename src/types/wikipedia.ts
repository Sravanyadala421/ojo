export interface WikipediaSearchResult {
  ns: number;
  title: string;
  pageid: number;
  size: number;
  wordcount: number;
  snippet: string;
  timestamp: string;
}

export interface WikipediaSearchResponse {
  batchcomplete: string;
  continue?: {
    sroffset: number;
    continue: string;
  };
  query: {
    searchinfo: {
      totalhits: number;
    };
    search: WikipediaSearchResult[];
  };
}

export interface WikipediaPageInfo {
  pageid: number;
  ns: number;
  title: string;
  contentmodel: string;
  pagelanguage: string;
  pagelangdir: string;
  touched: string;
  lastrevid: number;
  length: number;
  fullurl: string;
  editurl: string;
  canonicalurl: string;
}

export interface WikipediaExtract {
  pageid: number;
  ns: number;
  title: string;
  extract: string;
}

export interface WikipediaPageResponse {
  batchcomplete: string;
  query: {
    pages: {
      [key: string]: WikipediaPageInfo & WikipediaExtract;
    };
  };
}

export interface WikipediaImageInfo {
  url: string;
  descriptionurl: string;
  descriptionshorturl: string;
}

export interface WikipediaImageResponse {
  batchcomplete: string;
  query: {
    pages: {
      [key: string]: {
        pageid: number;
        ns: number;
        title: string;
        imageinfo?: WikipediaImageInfo[];
      };
    };
  };
}

export interface BiographicalData {
  title: string;
  extract: string;
  fullUrl: string;
  lastModified: string;
  images: string[];
  categories: string[];
  infobox?: {
    [key: string]: string;
  };
}

export interface WikipediaApiError {
  error: {
    code: string;
    info: string;
  };
}