"use client";

import { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, Check, X, Loader2, HelpCircle } from "lucide-react";
import { toast } from "sonner";
import { apiClient } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface FAQItem {
  id: number;
  question: string;
  answer: string;
  category: string;
  order: number;
  is_active: boolean;
}

const CATEGORY_OPTIONS = [
  { value: "general", label: "General" },
  { value: "registration", label: "Registration & Tickets" },
  { value: "venue", label: "Venue & Logistics" },
  { value: "schedule", label: "Schedule & Speakers" },
  { value: "vip", label: "VIP Perks & Lounge" },
];

export function FaqTab() {
  const [faqs, setFaqs] = useState<FAQItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [category, setCategory] = useState("general");
  const [order, setOrder] = useState(0);

  const fetchFaqs = async () => {
    setLoading(true);
    try {
      const res: any = await apiClient("/content-settings/faq/");
      const items = res?.data || (Array.isArray(res) ? res : []);
      setFaqs(Array.isArray(items) ? items : []);
    } catch {
      toast.error("Failed to load FAQs");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFaqs();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setQuestion("");
    setAnswer("");
    setCategory("general");
    setOrder(faqs.length);
    setShowForm(false);
  };

  const handleStartCreate = () => {
    setEditingId(null);
    setQuestion("");
    setAnswer("");
    setCategory("general");
    setOrder(faqs.length);
    setShowForm(true);
  };

  const handleStartEdit = (faq: FAQItem) => {
    setEditingId(faq.id);
    setQuestion(faq.question);
    setAnswer(faq.answer);
    setCategory(faq.category || "general");
    setOrder(faq.order || 0);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || !answer.trim()) {
      toast.error("Question and answer are required");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        question: question.trim(),
        answer: answer.trim(),
        category,
        order: Number(order) || 0,
        is_active: true,
      };
      if (editingId !== null) {
        await apiClient(`/content-settings/faq/${editingId}/`, {
          method: "PUT",
          data: payload,
        });
        toast.success("FAQ updated successfully");
      } else {
        await apiClient("/content-settings/faq/", {
          method: "POST",
          data: payload,
        });
        toast.success("FAQ created successfully");
      }
      resetForm();
      await fetchFaqs();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save FAQ");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Are you sure you want to delete this FAQ?")) return;
    try {
      await apiClient(`/content-settings/faq/${id}/`, { method: "DELETE" });
      toast.success("FAQ deleted");
      setFaqs((prev) => prev.filter((item) => item.id !== id));
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete FAQ");
    }
  };

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-base font-bold text-gray-900">Frequently Asked Questions (FAQ)</h4>
          <p className="text-xs text-gray-500">
            Create, edit, or delete FAQs shown directly on the mobile app Home screen.
          </p>
        </div>
        {!showForm && (
          <Button type="button" onClick={handleStartCreate} className="rounded-full gap-1.5 text-xs px-4 h-9">
            <Plus className="h-4 w-4" />
            Add FAQ
          </Button>
        )}
      </div>

      {showForm && (
        <form
          onSubmit={handleSave}
          className="p-5 rounded-2xl border border-blue-100 bg-blue-50/40 space-y-4"
        >
          <h5 className="text-sm font-bold text-gray-900">
            {editingId !== null ? "Edit FAQ" : "Create New FAQ"}
          </h5>
          <div className="space-y-1.5">
            <Label htmlFor="faq-question" required>Question</Label>
            <Input
              id="faq-question"
              required
              placeholder="e.g. What time does check-in open?"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="bg-white"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="faq-answer" required>Answer</Label>
            <textarea
              id="faq-answer"
              required
              rows={3}
              placeholder="Write a clear and helpful answer..."
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[oklch(0.48_0.1394_252.75)]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="faq-category">Category</Label>
              <select
                id="faq-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[oklch(0.48_0.1394_252.75)]"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="faq-order">Display Order</Label>
              <Input
                id="faq-order"
                type="number"
                value={order}
                onChange={(e) => setOrder(Number(e.target.value))}
                className="bg-white"
              />
            </div>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <Button type="submit" disabled={saving} className="rounded-full gap-1.5 h-9 px-5 text-xs">
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              {editingId !== null ? "Update FAQ" : "Create FAQ"}
            </Button>
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 text-xs font-semibold cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-gray-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading FAQs...
        </div>
      ) : faqs.length === 0 ? (
        <div className="py-12 rounded-2xl border border-dashed border-gray-200 flex flex-col items-center justify-center text-center gap-2 text-gray-400">
          <HelpCircle className="h-8 w-8 opacity-50" />
          <p className="text-sm font-semibold text-gray-600">No FAQs added yet</p>
          <p className="text-xs">Click &ldquo;Add FAQ&rdquo; to create your first question &amp; answer.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {faqs.map((faq) => (
            <div
              key={faq.id}
              className="p-4 rounded-2xl border border-gray-200/80 bg-gray-50/50 hover:bg-gray-50 transition-colors flex items-start justify-between gap-4"
            >
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h5 className="text-sm font-bold text-gray-900">{faq.question}</h5>
                  <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-semibold capitalize">
                    {faq.category}
                  </span>
                </div>
                <p className="text-xs text-gray-600 whitespace-pre-line leading-relaxed">{faq.answer}</p>
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => handleStartEdit(faq)}
                  className="p-2 rounded-full border border-gray-200 bg-white text-gray-600 hover:text-blue-600 hover:border-blue-200 cursor-pointer"
                  title="Edit FAQ"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(faq.id)}
                  className="p-2 rounded-full border border-gray-200 bg-white text-gray-600 hover:text-red-600 hover:border-red-200 cursor-pointer"
                  title="Delete FAQ"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
