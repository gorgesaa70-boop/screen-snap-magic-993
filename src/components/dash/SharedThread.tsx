import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { inputCls, btnPrimary } from "@/components/site/ui";
import { formatDate } from "@/components/site/data";

const WHO: Record<string, string> = { owner: "صاحب السكن", customer: "المستأجر", staff: "فاليو عقار" };

/** The conversation on one shared-housing request, between the owner, the tenant and Value Aqar.
 * Phone numbers, emails and links are hidden by the database, so contact stays on the platform. */
export function SharedThread({ requestId, canWrite = true, onSent }: { requestId: string; canWrite?: boolean; onSent?: () => void }) {
  const q = useQuery({
    queryKey: ["shared-thread", requestId],
    refetchInterval: 30_000,
    queryFn: async () => { const { data, error } = await supabase.rpc("shared_thread", { _request: requestId }); if (error) throw error; return data ?? []; },
  });
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!body.trim()) return;
    setBusy(true);
    const { error } = await supabase.rpc("shared_send", { _request: requestId, _body: body.trim() });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setBody("");
    void q.refetch();
    onSent?.();
  };
  const list = q.data ?? [];
  return (
    <div className="mt-3 space-y-2 rounded-xl bg-secondary/50 p-3">
      {q.isLoading ? <div className="h-10 animate-pulse rounded-lg bg-muted" />
        : list.length === 0 ? <p className="text-xs text-muted-foreground">لسه مفيش رسايل.</p>
        : (
          <ul className="max-h-72 space-y-1.5 overflow-y-auto">
            {list.map((m) => (
              <li key={m.id} className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${m.mine ? "ms-auto bg-primary text-primary-foreground" : "bg-card"}`}>
                <p className={`text-[10px] font-bold ${m.mine ? "text-primary-foreground/70" : "text-muted-foreground"}`}>{m.mine ? "إنت" : WHO[m.sender] ?? ""} · {formatDate(m.created_at)}</p>
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
              </li>
            ))}
          </ul>
        )}
      {canWrite && (
        <div className="flex gap-2">
          <input className={inputCls} maxLength={1000} placeholder="اكتب رسالة…" value={body} onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void send(); } }} />
          <button aria-label="ابعت" className={`${btnPrimary} shrink-0 px-3`} disabled={busy || !body.trim()} onClick={() => void send()}><Send className="size-4" /></button>
        </div>
      )}
      <p className="text-[11px] text-muted-foreground">التواصل من خلال فاليو عقار بس: الأرقام والإيميلات واللينكات بتتخفي.</p>
    </div>
  );
}
