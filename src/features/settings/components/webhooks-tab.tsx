"use client";

import { useState, useEffect } from "react";
import { Webhook, Send, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { apiClient } from "@/lib/api-client";

export function WebhooksTab() {
  const [webhookUrls, setWebhookUrls] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    apiClient("/content/webhooks/")
      .then((res: any) => {
        const val = res?.data?.webhook_urls ?? res?.webhook_urls ?? "";
        setWebhookUrls(val);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient("/content/webhooks/", {
        method: "PUT",
        data: { webhook_urls: webhookUrls },
      });
      toast.success("Webhook URLs saved! Events will sync automatically.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save webhook URLs");
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      await apiClient("/content/webhooks/", {
        method: "POST",
        data: {},
      });
      toast.success("Test webhook sent to configured URL(s)!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to send test webhook");
    } finally {
      setTesting(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-2xl text-left">
      <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-100 flex items-start gap-3">
        <Webhook className="h-5 w-5 text-[oklch(0.48_0.1394_252.75)] flex-shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs text-gray-700">
          <p className="font-bold text-gray-900">
            Third-Party CRM / Automation Webhooks
          </p>
          <p>
            Automatically sends a real-time JSON <code className="px-1 py-0.5 rounded bg-white">POST</code> payload whenever a user registers for an event (<code className="px-1 py-0.5 rounded bg-white">event.registered</code>) or is marked Attended at check-in (<code className="px-1 py-0.5 rounded bg-white">ticket.attended</code>).
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="webhookUrls">
          Webhook Endpoint URL(s) (one per line or comma-separated)
        </Label>
        <textarea
          id="webhookUrls"
          rows={4}
          disabled={loading}
          placeholder="https://services.leadconnectorhq.com/hooks/..."
          value={webhookUrls}
          onChange={(e) => setWebhookUrls(e.target.value)}
          className="w-full rounded-2xl border border-gray-200 bg-[#F6F7F9] p-4 text-sm text-gray-800 font-mono focus:outline-none focus:ring-2 focus:ring-[oklch(0.48_0.1394_252.75)]"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          disabled={saving || loading}
          className="h-11 px-6 rounded-full font-semibold inline-flex items-center gap-2"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? "Saving..." : "Save Webhooks"}</span>
        </Button>

        <button
          type="button"
          onClick={handleTest}
          disabled={testing || loading || !webhookUrls.trim()}
          className="h-11 px-6 rounded-full border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 font-semibold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          <span>{testing ? "Sending..." : "Send Test Ping"}</span>
        </button>
      </div>
    </form>
  );
}
