
import { extractionProvider } from "@/lib/processing/extraction-provider";
import type { ExtractionInput } from "@/lib/processing/extraction-schema";
import type { IntegratedExtractionResult } from "@/lib/processing/extraction-provider";

export const secretary = {
  id: "secretary" as const,

  async extract(
    input: ExtractionInput,
  ): Promise<IntegratedExtractionResult> {
    return extractionProvider.extract(input);
  },
};
