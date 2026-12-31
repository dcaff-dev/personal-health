import type { RecordType } from "@/lib/types";

export const SCORING_DIMENSIONS = [
  "sleep",
  "sleep_consistency",
  "exercise_alignment",
  "activity_level",
  "recovery",
  "nutrition",
] as const;

export type ScoringDimension =
  (typeof SCORING_DIMENSIONS)[number];

export interface Classification {
  record_type: RecordType;
  category: string;
  subcategory: string;
  matched_label: string | null;
  confidence: number;
  scoring_dimensions: ScoringDimension[];
  contextual_dimensions: ScoringDimension[];
  interpretation_notes: string[];
}

interface TaxonomyEntry {
  record_type: RecordType;
  category: string;
  subcategory: string;
  aliases: string[];
  scoring_dimensions: ScoringDimension[];
  contextual_dimensions?: ScoringDimension[];
}

const TAXONOMY: TaxonomyEntry[] = [
  {
    record_type: "activity",
    category: "activity",
    subcategory: "running",
    aliases: [
      "run", "running", "ran", "jog", "jogging", "jogged",
      "road run", "trail run", "treadmill run", "distance run",
      "long run", "easy run", "tempo run", "interval run",
      "track workout", "track session", "5k", "10k", "marathon",
      "half marathon", "cross country", "xc",
    ],
    scoring_dimensions: ["activity_level", "exercise_alignment"],
    contextual_dimensions: ["recovery"],
  },
  {
    record_type: "activity",
    category: "activity",
    subcategory: "sprinting",
    aliases: [
      "sprint", "sprinting", "sprints", "speed work",
      "acceleration", "accelerations", "flying sprints",
      "flys", "max velocity", "top speed", "starts",
      "block starts", "wickets", "bounds", "plyometrics",
      "plyos", "hurdle hops",
    ],
    scoring_dimensions: ["activity_level", "exercise_alignment"],
    contextual_dimensions: ["recovery"],
  },
  {
    record_type: "activity",
    category: "activity",
    subcategory: "strength_training",
    aliases: [
      "lifting", "lift", "lifted", "weightlifting",
      "weights", "strength training", "gym", "workout",
      "resistance training", "powerlifting", "bodybuilding",
      "upper body", "lower body", "leg day", "push day",
      "pull day", "full body", "bench", "squat", "deadlift",
      "power clean",
    ],
    scoring_dimensions: ["activity_level", "exercise_alignment"],
    contextual_dimensions: ["recovery"],
  },
  {
    record_type: "activity",
    category: "activity",
    subcategory: "cycling",
    aliases: [
      "cycling", "cycle", "cycled", "bike", "biking",
      "bicycle", "spin class", "stationary bike",
      "mountain biking", "road cycling",
    ],
    scoring_dimensions: ["activity_level", "exercise_alignment"],
    contextual_dimensions: ["recovery"],
  },
  {
    record_type: "activity",
    category: "activity",
    subcategory: "walking",
    aliases: [
      "walk", "walking", "walked", "hike", "hiking",
      "hiked", "steps", "stroll", "strolled",
    ],
    scoring_dimensions: ["activity_level"],
    contextual_dimensions: ["recovery"],
  },
  {
    record_type: "activity",
    category: "activity",
    subcategory: "swimming",
    aliases: [
      "swim", "swimming", "swam", "pool session",
      "laps", "open water swimming",
    ],
    scoring_dimensions: ["activity_level", "exercise_alignment"],
    contextual_dimensions: ["recovery"],
  },
  {
    record_type: "activity",
    category: "activity",
    subcategory: "skiing",
    aliases: [
      "ski", "skiing", "skied", "ski race", "ski training",
      "freeski", "slalom", "giant slalom", "gs",
      "ski session", "snowboarding", "snowboard",
    ],
    scoring_dimensions: ["activity_level", "exercise_alignment"],
    contextual_dimensions: ["recovery"],
  },
  {
    record_type: "activity",
    category: "activity",
    subcategory: "sports",
    aliases: [
      "soccer", "football", "basketball", "tennis",
      "baseball", "volleyball", "lacrosse", "rugby",
      "field hockey", "ultimate frisbee", "sport practice",
      "practice", "game", "match", "competition",
    ],
    scoring_dimensions: ["activity_level", "exercise_alignment"],
    contextual_dimensions: ["recovery"],
  },
  {
    record_type: "activity",
    category: "activity",
    subcategory: "mobility",
    aliases: [
      "mobility", "stretching", "stretches", "stretch",
      "yoga", "foam rolling", "dynamic warmup",
      "warm up", "warmup", "cooldown", "cool down",
    ],
    scoring_dimensions: ["activity_level"],
    contextual_dimensions: ["recovery"],
  },
  {
    record_type: "sleep",
    category: "sleep",
    subcategory: "sleep_duration",
    aliases: [
      "sleep", "slept", "sleeping", "sleep duration",
      "hours of sleep", "night sleep", "overnight sleep",
      "rested overnight",
    ],
    scoring_dimensions: ["sleep"],
    contextual_dimensions: ["recovery"],
  },
  {
    record_type: "sleep",
    category: "sleep",
    subcategory: "sleep_timing",
    aliases: [
      "bedtime", "went to bed", "fell asleep",
      "wake time", "woke up", "wakeup", "wake-up",
      "sleep schedule", "sleep timing",
    ],
    scoring_dimensions: ["sleep", "sleep_consistency"],
    contextual_dimensions: ["recovery"],
  },
  {
    record_type: "sleep",
    category: "sleep",
    subcategory: "sleep_quality",
    aliases: [
      "sleep quality", "restless sleep", "deep sleep",
      "rem sleep", "light sleep", "sleep interruptions",
      "woke during night", "night waking", "sleep efficiency",
      "sleep score", "sleep rating", "sleep quality rating",
    ],
    scoring_dimensions: ["sleep"],
    contextual_dimensions: ["recovery"],
  },
  {
    record_type: "meal",
    category: "nutrition",
    subcategory: "meal",
    aliases: [
      "food", "meal", "ate", "eating", "breakfast",
      "lunch", "dinner", "supper", "brunch", "snack",
      "snacking", "burger", "sandwich", "salad",
      "pasta", "rice", "chicken", "beef", "fish",
      "vegetables", "fruit", "dessert", "pizza", "taco", "sushi", "cereal",
    ],
    scoring_dimensions: ["nutrition"],
  },
  {
    record_type: "hydration",
    category: "nutrition",
    subcategory: "hydration",
    aliases: [
      "water", "hydration", "drank water", "fluids",
      "electrolytes", "sports drink", "fluid intake", "gatorade", "powerade", "coconut water", "tea", "coffee",
    ],
    scoring_dimensions: ["nutrition"],
  },
  {
    record_type: "supplement",
    category: "nutrition",
    subcategory: "supplement",
    aliases: [
      "supplement", "supplements", "vitamin",
      "vitamins", "creatine", "protein powder",
      "multivitamin", "omega-3", "fish oil", "magnesium",
      "zinc", "iron", "calcium", "probiotic",
      "pre-workout", "post-workout", "amino acids",
      "branched-chain amino acids", "bcaas",
    ],
    scoring_dimensions: ["nutrition"],
  },
  {
    record_type: "recovery",
    category: "recovery",
    subcategory: "soreness",
    aliases: [
      "soreness", "sore", "muscle soreness", "doms",
      "tightness", "stiffness", "muscle tightness",
    ],
    scoring_dimensions: ["recovery"],
  },
  {
    record_type: "recovery",
    category: "recovery",
    subcategory: "fatigue",
    aliases: [
      "fatigue", "tired", "tiredness", "exhausted",
      "low energy", "mental fatigue", "physical fatigue",
      "feeling drained", "burnout", "overtraining",
    ],
    scoring_dimensions: ["recovery"],
  },
  {
    record_type: "recovery",
    category: "recovery",
    subcategory: "rest",
    aliases: [
      "rest", "rest day", "recovery day", "day off",
      "off day", "relaxing", "relaxed", "massage",
      "recovery session", "mobility", "stretching", "yoga", "foam rolling",
    ],
    scoring_dimensions: ["recovery"],
  },
  {
    record_type: "context",
    category: "wellbeing",
    subcategory: "mood",
    aliases: [
      "mood", "feeling", "feel", "felt", "happy",
      "sad", "frustrated", "stressed", "calm",
      "motivated", "unmotivated", "anxious",
      "positive mood", "negative mood",
    ],
    scoring_dimensions: [],
    contextual_dimensions: ["recovery"],
  },
  {
    record_type: "context",
    category: "wellbeing",
    subcategory: "stress",
    aliases: [
      "stress", "stressed", "pressure", "overwhelmed",
      "school stress", "work stress", "life stress",
    ],
    scoring_dimensions: [],
    contextual_dimensions: ["recovery"],
  },
  {
    record_type: "performance",
    category: "performance",
    subcategory: "performance_result",
    aliases: [
      "personal record", "pr", "pb", "best time",
      "race result", "competition result", "time trial",
      "test result", "sprint time", "split",
      "performance", "result",
    ],
    scoring_dimensions: ["exercise_alignment"],
    contextual_dimensions: ["activity_level", "recovery"],
  },
  {
    record_type: "measurement",
    category: "measurement",
    subcategory: "physical_measurement",
    aliases: [
      "measurement", "height", "body measurement",
      "resting heart rate", "heart rate", "hr",
      "blood pressure", "temperature",
    ],
    scoring_dimensions: [],
    contextual_dimensions: ["recovery"],
  },
];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function classifyLabel(
  label: string
): Classification | null {
  const normalized = normalize(label);

  if (!normalized) {
    return null;
  }

  const matches = TAXONOMY
    .flatMap((entry) =>
      entry.aliases.map((alias) => ({
        entry,
        alias: normalize(alias),
      }))
    )
    .filter(({ alias }) =>
      normalized === alias ||
      normalized.includes(alias) ||
      alias.includes(normalized)
    )
    .sort((a, b) => b.alias.length - a.alias.length);

  const best = matches[0];

  if (!best) {
    return null;
  }

  return {
    record_type: best.entry.record_type,
    category: best.entry.category,
    subcategory: best.entry.subcategory,
    matched_label: best.alias,
    confidence: normalized === best.alias ? 1 : 0.9,
    scoring_dimensions: best.entry.scoring_dimensions,
    contextual_dimensions:
      best.entry.contextual_dimensions ?? [],
    interpretation_notes: [],
  };
}

export function classifyFreeText(
  text: string
): Classification | null {
  const normalized = normalize(text);

  if (!normalized) {
    return null;
  }

  const matches = TAXONOMY
    .flatMap((entry) =>
      entry.aliases.map((alias) => ({
        entry,
        alias: normalize(alias),
      }))
    )
    .filter(({ alias }) => {
      if (alias.length <= 3) {
        return new RegExp(
          `(^|\\s)${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|\\s)`
        ).test(normalized);
      }

      return normalized.includes(alias);
    })
    .sort((a, b) => b.alias.length - a.alias.length);

  const best = matches[0];

  if (!best) {
    return null;
  }

  return {
    record_type: best.entry.record_type,
    category: best.entry.category,
    subcategory: best.entry.subcategory,
    matched_label: best.alias,
    confidence: 0.82,
    scoring_dimensions: best.entry.scoring_dimensions,
    contextual_dimensions:
      best.entry.contextual_dimensions ?? [],
    interpretation_notes: [
      "Category inferred from the entry text.",
    ],
  };
}