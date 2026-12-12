import {
  ASSISTANT_DAILY_LIMIT,
  ASSISTANT_MAX_MESSAGE_LENGTH,
  getRemainingRequests,
  isAssistantAvailable,
} from "@/lib/assistant";
import { getCurrentUser } from "@/lib/dal";
import { AssistantWidget } from "./AssistantWidget";

// ID-31: Schwebender KI-Assistent auf jeder Seite – nur für angemeldete Nutzer und nur, wenn ein
// KI-Anbieter eingerichtet ist. Liest das Session-Cookie → im Layout in <Suspense> einbinden,
// damit die statische Hülle erhalten bleibt (wie UserNav im Header).
export async function FloatingAssistant() {
  const user = await getCurrentUser();
  if (!user || !isAssistantAvailable()) return null;

  const remaining = await getRemainingRequests(user.id);
  return (
    <AssistantWidget
      owner={user.id}
      initialRemaining={remaining}
      dailyLimit={ASSISTANT_DAILY_LIMIT}
      maxLength={ASSISTANT_MAX_MESSAGE_LENGTH}
    />
  );
}
