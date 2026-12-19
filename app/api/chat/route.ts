import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  streamText,
  type UIMessage,
} from "ai";
import { claudeModel } from "@/lib/ai/model";
import { createClient } from "@/lib/supabase/server";
import { buildChatContext, CHAT_SYSTEM_PROMPT } from "@/lib/ai/chat-context";
import { detectAdviceSeeking } from "@/lib/ai/guardrails";
import { detectSeries, averageDailyVariableSpend } from "@/lib/cfo/metrics";
import { projectCashFlow } from "@/lib/finance/forecast";
import { sumAccountCash } from "@/lib/finance/cash";
import type { Account, Transaction } from "@/lib/types/database";

export const maxDuration = 60;

function getTextFromUIMessage(message: UIMessage | undefined): string {
  return (
    message?.parts
      ?.filter((p): p is { type: "text"; text: string } => p.type === "text")
      .map((p) => p.text)
      .join("") ?? ""
  );
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { messages, sessionId } = (await request.json()) as {
    messages: UIMessage[];
    sessionId?: string;
  };

  let activeSessionId = sessionId;

  if (!activeSessionId) {
    const { data: session } = await supabase
      .from("chat_sessions")
      .insert({ user_id: user.id, title: "New chat" })
      .select("id")
      .single();
    activeSessionId = session?.id;
  }

  const lastUser = messages.at(-1);
  const lastUserMessage =
    lastUser?.role === "user" ? getTextFromUIMessage(lastUser) : "";

  if (activeSessionId && lastUserMessage) {
    await supabase.from("chat_messages").insert({
      session_id: activeSessionId,
      role: "user",
      content: lastUserMessage,
    });

    if (messages.length === 1) {
      const title = lastUserMessage.slice(0, 50) + (lastUserMessage.length > 50 ? "..." : "");
      await supabase
        .from("chat_sessions")
        .update({ title })
        .eq("id", activeSessionId);
    }
  }

  const guard = detectAdviceSeeking(lastUserMessage);
  if (guard.blocked && guard.refusalMessage) {
    const refusal = guard.refusalMessage;
    if (activeSessionId) {
      await supabase.from("chat_messages").insert({
        session_id: activeSessionId,
        role: "assistant",
        content: refusal,
      });
    }

    const stream = createUIMessageStream({
      execute: ({ writer }) => {
        writer.write({ type: "text-start", id: "refusal" });
        writer.write({ type: "text-delta", id: "refusal", delta: refusal });
        writer.write({ type: "text-end", id: "refusal" });
      },
    });

    return createUIMessageStreamResponse({
      stream,
      headers: { "X-Session-Id": activeSessionId ?? "" },
    });
  }

  const [{ data: transactions }, { data: accounts }] = await Promise.all([
    supabase
      .from("transactions")
      .select("*")
      .eq("user_id", user.id)
      .order("date", { ascending: false })
      .limit(500),
    supabase.from("accounts").select("*").eq("user_id", user.id),
  ]);

  const txList = (transactions ?? []) as Transaction[];
  const accountList = (accounts ?? []) as Account[];
  const recurring = detectSeries(txList);
  const cash = sumAccountCash(accountList, accountList[0]?.currency ?? "GBP");
  const forecast = projectCashFlow({
    startingBalance: cash.total,
    recurring,
    averageDailyVariableSpend: averageDailyVariableSpend(txList),
    days: 90,
    lowBalanceThreshold: 0,
  });

  const context = buildChatContext(txList, {
    balances: accountList.map((account) => ({
      name: account.name,
      currentBalance: account.current_balance,
      availableBalance: account.available_balance,
      currency: account.currency,
    })),
    recurringSeries: recurring,
    forecastSnippet: forecast,
  });

  const result = streamText({
    model: claudeModel,
    system: `${CHAT_SYSTEM_PROMPT}\n\n${context}`,
    messages: await convertToModelMessages(messages),
    onFinish: async ({ text }) => {
      if (activeSessionId && text) {
        await supabase.from("chat_messages").insert({
          session_id: activeSessionId,
          role: "assistant",
          content: text,
        });
      }
    },
  });

  return result.toUIMessageStreamResponse({
    headers: {
      "X-Session-Id": activeSessionId ?? "",
    },
  });
}
