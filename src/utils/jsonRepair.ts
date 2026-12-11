/**
 * Safely parses JSON returned by Gemini, stripping markdown fences if present
 * and recovering valid complete cluster items if the JSON stream was truncated
 * at the end of a long reasoning trace.
 */
export function parseAndRepairGeminiJson<T = Record<string, unknown>>(
  raw: string
): T {
  let cleaned = (raw || "").trim();
  if (!cleaned) {
    throw new Error("Resposta vazia recebida do modelo de IA.");
  }

  // Strip optional markdown code fences
  cleaned = cleaned
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  // First attempt: direct JSON.parse
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Attempt recovery if JSON was truncated mid-stream inside "clusters": [ ...
    const firstBrace = cleaned.indexOf("{");
    if (firstBrace === -1) {
      throw new Error("Formato JSON não identificado na resposta da IA.");
    }
    const sub = cleaned.slice(firstBrace);

    // Find the last complete cluster object closing `}` before truncation
    const clustersKeyIdx = sub.indexOf('"clusters"');
    if (clustersKeyIdx !== -1) {
      // Search backwards from the end for a closing `}` that completes a cluster item
      let searchPos = sub.length - 1;
      while (searchPos > clustersKeyIdx) {
        const closeBraceIdx = sub.lastIndexOf("}", searchPos);
        if (closeBraceIdx === -1 || closeBraceIdx <= clustersKeyIdx) break;

        const candidate = sub.slice(0, closeBraceIdx + 1) + "]}";
        try {
          return JSON.parse(candidate) as T;
        } catch {
          searchPos = closeBraceIdx - 1;
        }
      }
    }

    throw new Error("Não foi possível decodificar a estrutura JSON retornada pela IA.");
  }
}
