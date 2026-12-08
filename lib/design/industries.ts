/**
 * Industries used to find fitting cover photos. EB3 doesn't hold an industry
 * for most groups, so it is guessed from the company name
 * (app/api/suggest-industry/route.ts) and the user can correct it. "general"
 * is the safe default: workplace and people photos suit any company.
 *
 * `searchTerm` is what the photo search uses. `libraryCategories` are the
 * local catalog categories that genuinely fit; empty means the local library
 * has nothing relevant, so only a live photo search can serve that industry.
 */
export interface Industry {
  id: string;
  label: string;
  searchTerm: string;
  libraryCategories: string[];
  keywords: string[];
}

export const GENERAL_INDUSTRY_ID = "general";

export const INDUSTRIES: Industry[] = [
  { id: GENERAL_INDUSTRY_ID, label: "General / not sure", searchTerm: "diverse employees workplace", libraryCategories: ["business", "people"], keywords: [] },
  { id: "agriculture", label: "Agriculture & Farming", searchTerm: "farm tractor agriculture", libraryCategories: [], keywords: ["farm", "farms", "farming", "agri", "agriculture", "agricultural", "ranch", "dairy", "grain", "crop", "crops", "orchard", "tractor", "seed", "feed"] },
  { id: "construction", label: "Construction & Trades", searchTerm: "construction workers building site", libraryCategories: [], keywords: ["construction", "builders", "building", "contractors", "contracting", "roofing", "plumbing", "electric", "electrical", "hvac", "paving", "concrete", "excavating", "masonry"] },
  { id: "manufacturing", label: "Manufacturing & Industrial", searchTerm: "factory manufacturing workers", libraryCategories: [], keywords: ["manufacturing", "manufacturer", "industries", "industrial", "machine", "machining", "fabrication", "steel", "metal", "metals", "plastics", "foundry", "tool", "tooling"] },
  { id: "transportation", label: "Transportation & Logistics", searchTerm: "truck logistics warehouse", libraryCategories: [], keywords: ["logistics", "trucking", "freight", "transport", "transportation", "shipping", "warehouse", "warehousing", "distribution", "courier", "airline", "aviation", "rail", "marine"] },
  { id: "healthcare", label: "Healthcare & Medical", searchTerm: "doctors nurses hospital", libraryCategories: ["healthcare"], keywords: ["health", "healthcare", "medical", "hospital", "clinic", "dental", "dentistry", "pharmacy", "physicians", "surgery", "orthopedic", "pediatrics", "nursing", "hospice", "therapy", "rehabilitation"] },
  { id: "senior-care", label: "Senior Living & Care", searchTerm: "senior living caregiver", libraryCategories: ["seniors"], keywords: ["senior", "seniors", "retirement", "assisted", "eldercare", "elder"] },
  { id: "education", label: "Education", searchTerm: "school teacher classroom", libraryCategories: [], keywords: ["school", "schools", "university", "college", "academy", "education", "learning", "district", "montessori", "isd"] },
  { id: "government", label: "Government & Public Sector", searchTerm: "city government public service", libraryCategories: [], keywords: ["city", "county", "municipal", "township", "state", "government", "fire", "police", "sheriff", "authority"] },
  { id: "nonprofit", label: "Nonprofit & Community", searchTerm: "community volunteers", libraryCategories: ["people"], keywords: ["foundation", "charity", "nonprofit", "church", "ministries", "ymca", "association", "community", "society"] },
  { id: "finance", label: "Banking, Finance & Insurance", searchTerm: "finance professionals office", libraryCategories: ["business"], keywords: ["bank", "banking", "credit", "union", "financial", "finance", "insurance", "capital", "investment", "investments", "wealth", "mortgage", "accounting", "cpa"] },
  { id: "technology", label: "Technology & Software", searchTerm: "technology team software office", libraryCategories: ["business"], keywords: ["software", "technology", "technologies", "tech", "systems", "data", "digital", "cloud", "cyber", "semiconductor", "it"] },
  { id: "professional", label: "Legal & Professional Services", searchTerm: "business professionals meeting", libraryCategories: ["business"], keywords: ["law", "legal", "attorneys", "consulting", "consultants", "partners", "engineering", "engineers", "architects", "marketing", "staffing"] },
  { id: "retail", label: "Retail & Grocery", searchTerm: "retail store employees", libraryCategories: [], keywords: ["retail", "store", "stores", "market", "markets", "grocery", "supermarket", "shop", "shops", "outfitters", "supply"] },
  { id: "hospitality", label: "Hospitality & Food Service", searchTerm: "restaurant hotel staff", libraryCategories: [], keywords: ["restaurant", "restaurants", "hotel", "hotels", "resort", "resorts", "catering", "hospitality", "cafe", "bakery", "brewing", "brewery", "foods", "food"] },
  { id: "energy", label: "Energy & Utilities", searchTerm: "energy utility workers", libraryCategories: [], keywords: ["energy", "oil", "gas", "petroleum", "solar", "wind", "power", "utility", "utilities", "water", "mining", "coal"] },
  { id: "real-estate", label: "Real Estate & Property", searchTerm: "real estate property", libraryCategories: [], keywords: ["realty", "properties", "property", "homes", "housing", "apartments", "management"] },
  { id: "automotive", label: "Automotive & Dealerships", searchTerm: "auto mechanic car dealership", libraryCategories: [], keywords: ["auto", "automotive", "motors", "dealership", "collision", "tire", "tires", "chevrolet", "ford", "toyota"] }
];

export function getIndustry(id: string | undefined | null): Industry | undefined {
  return INDUSTRIES.find((i) => i.id === id);
}

/** Offline guess from whole words in the name. Used when the AI is
 * unavailable. Returns "general" when nothing matches. */
export function guessIndustryFromName(companyName: string): string {
  const words = new Set(companyName.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
  let bestId = GENERAL_INDUSTRY_ID;
  let bestScore = 0;
  for (const industry of INDUSTRIES) {
    const score = industry.keywords.filter((k) => words.has(k)).length;
    if (score > bestScore) {
      bestScore = score;
      bestId = industry.id;
    }
  }
  return bestId;
}
