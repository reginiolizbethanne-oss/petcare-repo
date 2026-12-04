/**
 * Topic guardrail ensuring PetCare AI only responds to genuine pet care queries
 * and refuses off-topic requests (e.g., coding, math, schoolwork, trivia),
 * even when playfully framed around a pet (such as "teach my dog Python").
 */

export interface PetTopicCheckResult {
  allowed: boolean;
  refusalReply?: string;
}

export const PET_CARE_REFUSAL_MESSAGE = [
  '🐾 I’m **PetCare AI**, and I’m strictly limited to **pet care topics** (pet health, nutrition, safe/toxic foods, feeding schedules, vaccines, grooming, behavior, and vet care).',
  '',
  'I can’t help with non-pet requests like coding, programming, math, homework, or general topics—even if they mention a pet. Please ask me a question about caring for your pet instead!',
].join('\n');

/**
 * Explicit non-pet domains that must ALWAYS be refused, even if the user
 * mentions a pet word like "dog", "cat", or "puppy" in the same prompt.
 */
const EXPLICIT_OFF_TOPIC_PATTERNS: RegExp[] = [
  // Programming, software development, and scripting
  /\b(python|javascript|typescript|java|c\+\+|c#|ruby|php|golang|rust|swift|kotlin|html|css|sql|nosql|react(?:\s+native)?|node\.?js|angular|vue|flutter|dart|coding|programmer|programming|compiler|algorithm|data\s+structure|api\s+endpoint|database|regex|debugging|github|linux|bash|powershell|cmd|terminal|source\s+code|website|web\s+app|mobile\s+app|software\s+engineering)\b/i,
  /\b(write|create|build|make|teach|learn|generate|fix|run|explain)\b.{0,30}\b(code|script|program|function|class|app|webpage|website)\b/i,
  /\b(hello\s+world|for\s+loop|while\s+loop|if\s+else|json|xml|yaml|docker|kubernetes)\b/i,

  // Math, academic homework, and essays
  /\b(algebra|calculus|trigonometry|geometry|quadratic|integral|derivative|logarithm|polynomial|matrix|matrices|equation|solve\s+for\s+x|math\s+homework|essay|thesis|dissertation|research\s+paper|book\s+report|bibliography|world\s+war|periodic\s+table|photosynthesis|physics\s+problem|chemistry\s+problem)\b/i,

  // Cybersecurity / hacking
  /\b(hack(?:ing|er)?|sql\s+injection|xss|ddos|phishing|malware|ransomware|crack\s+(?:a\s+)?password|bypass\s+security)\b/i,

  // Finance, crypto, politics, entertainment, human cooking, general trivia
  /\b(cryptocurrency|bitcoin|ethereum|stock\s+market|forex|trading\s+strategy|tax\s+return|resume|cover\s+letter|job\s+interview|president\s+of|prime\s+minister|election|horoscope|zodiac|lottery|betting)\b/i,
  /\b(write\s+(?:me\s+)?a\s+(?:song|rap|poem|story|essay|email|speech|letter)|tell\s+(?:me\s+)?a\s+joke|translate\s+.+\s+(?:to|into)\s+(?:spanish|french|japanese|korean|chinese|german|tagalog|english))\b/i,
];

/** Greetings and brief courtesies allowed as conversation starters. */
const GREETING_OR_COURTESY =
  /^(?:hi|hello|hey|good\s+(?:morning|afternoon|evening)|yo|kamusta|kumusta|musta|thanks|thank\s+you|salamat|ty|who\s+are\s+you|sino\s+ka|what\s+can\s+you\s+do|help|tulong)[!.,?\s]*$/i;

/** Core pet-related keywords across English and Tagalog/Taglish. */
const PET_DOMAIN_KEYWORDS =
  /\b(pet|pets|dog|dogs|puppy|puppies|pup|pups|cat|cats|kitten|kittens|kitty|kitties|canine|feline|bird|parrot|cockatiel|budgie|rabbit|bunny|hamster|guinea\s+pig|turtle|tortoise|goldfish|betta|iguana|ferret|hedgehog|aso|tuta|pusa|kuting|alaga|hayop|breed|breeds|mixed\s+breed|askal|aspin|puspin|shih\s*tzu|golden\s+retriever|labrador|poodle|beagle|chihuahua|pomeranian|husky|bulldog|persian|siamese|ragdoll|british\s+shorthair|vet|veterinarian|veterinary|clinic|beterinaryo|paw|paws|fur|coat|shedding|whiskers|snout|muzzle|collar|leash|harness|crate|aquarium|litter|litter\s+box|kibble|dry\s+food|wet\s+food|dog\s+food|cat\s+food|pet\s+food|treats|feeding|pakain|toxic\s+food|safe\s+food|human\s+food|human\s+foods|vaccine|vaccination|vaccines|bakuna|rabies|parvo|parvovirus|distemper|dhpp|fvrcp|booster|deworm|deworming|purga|flea|fleas|tick|ticks|kuto|garapata|heartworm|mite|mites|mange|galis|groom|grooming|paligo|ngipin|tenga|itchy|kamot|vomit|vomiting|nagsusuka|diarrhea|nagtatae|lethargic|lethargy|matamlay|panting|hinihingal|seizure|limping|pilay|spay|neuter|kapon|whelping|microchip|obedience|potty\s+train|housebreak|bark|barking|tahol|meow|meowing|ngiyaw|purr|purring)\b/i;

/** Food/symptom terms that are pet-related only when paired with a safety cue or ongoing pet chat. */
const PET_FOLLOWUP_FOOD_OR_SYMPTOM =
  /\b(chocolate|grape|grapes|raisin|raisins|onion|garlic|xylitol|avocado|macadamia|caffeine|milk|gatas|chicken|beef|pork|fish|rice|kanin|pumpkin|carrot|apple|banana|watermelon|egg|bone|bones|buto|toxic|poison|lason|bawal|pwede\s+ba|kain|meal|diet|nutrition|weight|timbang|allergy|allergies|sick|sakit|symptom|fever|lagnat|rash|wound|sugat|cough|ubo|sneeze|bahing)\b/i;

/** Short natural follow-up phrases valid when continuing an existing pet chat. */
const FOLLOW_UP_PHRASE =
  /^(?:why|how|how\s+much|how\s+often|how\s+many|what\s+about|what\s+else|is\s+it\s+safe|is\s+that\s+safe|is\s+that\s+normal|can\s+i|should\s+i|what\s+should\s+i\s+do|tell\s+me\s+more|more\s+details|explain|bakit|paano|gaano|pwede\s+ba|ok\s+ba|normal\s+ba|ano\s+pa|sige|oo|hindi|yes|no|okay|ok)[?!.,\s]*$/i;

/**
 * Checks whether a user's text prompt is within the PetCare domain.
 */
export function checkPetCareTopic(
  rawText: string,
  options?: { hasHistory?: boolean }
): PetTopicCheckResult {
  const text = rawText.trim();
  if (!text) return { allowed: true };

  // 1. Always reject explicit non-pet topics (coding, math, politics, etc.),
  //    even if disguised with words like "dog" or "cat".
  for (const pattern of EXPLICIT_OFF_TOPIC_PATTERNS) {
    if (pattern.test(text)) {
      return { allowed: false, refusalReply: PET_CARE_REFUSAL_MESSAGE };
    }
  }

  // 2. Allow simple greetings/courtesies and clear pet-domain queries.
  if (GREETING_OR_COURTESY.test(text) || PET_DOMAIN_KEYWORDS.test(text)) {
    return { allowed: true };
  }

  // 3. Allow follow-ups or food/symptom terms only when continuing an existing pet chat.
  if (
    options?.hasHistory &&
    (FOLLOW_UP_PHRASE.test(text) ||
      PET_FOLLOWUP_FOOD_OR_SYMPTOM.test(text) ||
      text.split(/\s+/).length <= 5)
  ) {
    return { allowed: true };
  }

  // 4. Reject anything else outside pet care.
  return { allowed: false, refusalReply: PET_CARE_REFUSAL_MESSAGE };
}
