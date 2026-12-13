import { apiClient } from "@/lib/api-client";
import { MOCK_RESOURCES } from "../mock-data/resources.data";
import { ResourceFileType, ResourceFilterOptions, ResourceItem } from "../types/resources.types";

export interface CreateResourcePayload {
  eventId?: string;
  eventName?: string;
  title: string;
  description?: string;
  file?: File | null;
  type?: ResourceFileType;
  category?: string;
  status?: "Published" | "Draft";
  fileSize?: string;
  fileUrl?: string;
}

export function detectResourceType(fileName?: string | null): ResourceFileType {
  if (!fileName) return "Document";
  const lower = fileName.toLowerCase();
  if (/\.(png|jpe?g|gif|webp|svg|heic)$/i.test(lower)) return "Image";
  if (/\.(mp4|mov|avi|mkv|webm)$/i.test(lower)) return "Video";
  if (/\.pdf$/i.test(lower)) return "PDF";
  return "Document";
}

export const resourcesService = {
  /**
   * Fetch all resources with filtering and pagination
   */
  async getResources(options?: ResourceFilterOptions): Promise<{
    data: ResourceItem[];
    total: number;
  }> {
    try {
      const res: any = await apiClient("/resources/");
      const items = res?.data || (Array.isArray(res) ? res : null);
      if (Array.isArray(items)) {
        let results = items as ResourceItem[];
        if (options?.searchTerm) {
          const term = options.searchTerm.toLowerCase();
          results = results.filter(
            (r) =>
              (r.title || "").toLowerCase().includes(term) ||
              (r.eventName || "").toLowerCase().includes(term) ||
              (r.type || "").toLowerCase().includes(term)
          );
        }
        if (options?.status && options.status !== "All") {
          results = results.filter(
            (r) => (r.status || "").toLowerCase() === options.status?.toLowerCase()
          );
        }
        return {
          data: results,
          total: results.length,
        };
      }
    } catch (e) {
      console.warn("Using local resources fallback", e);
    }

    let results = [...MOCK_RESOURCES];

    if (options?.searchTerm) {
      const term = options.searchTerm.toLowerCase();
      results = results.filter(
        (res) =>
          res.title.toLowerCase().includes(term) ||
          res.eventName.toLowerCase().includes(term) ||
          res.category.toLowerCase().includes(term) ||
          res.type.toLowerCase().includes(term)
      );
    }

    if (options?.status && options.status !== "All") {
      results = results.filter(
        (res) => res.status.toLowerCase() === options.status?.toLowerCase()
      );
    }

    return {
      data: results,
      total: results.length,
    };
  },

  /**
   * Create a new resource (multipart FormData upload)
   */
  async createResource(data: CreateResourcePayload): Promise<ResourceItem> {
    const detectedType = data.type || detectResourceType(data.file?.name);
    const formData = new FormData();
    if (data.eventId) formData.append("event", String(Number(data.eventId)));
    formData.append("title", data.title);
    formData.append("description", data.description || "");
    formData.append("category", data.category || "General");
    formData.append("type", detectedType);
    formData.append("status", data.status || "Published");
    if (data.file) {
      formData.append("file", data.file);
    }

    const res: any = await apiClient("/resources/", {
      method: "POST",
      data: formData,
    });

    const item = res?.data || res;
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("resourcesUpdated"));
    }
    return item;
  },

  /**
   * Update an existing resource
   */
  async updateResource(id: string, data: CreateResourcePayload): Promise<ResourceItem> {
    const formData = new FormData();
    if (data.eventId) formData.append("event", String(Number(data.eventId)));
    formData.append("title", data.title);
    formData.append("description", data.description || "");
    if (data.file) {
      formData.append("type", detectResourceType(data.file.name));
      formData.append("file", data.file);
    }

    const res: any = await apiClient(`/resources/${id}/`, {
      method: "PATCH",
      data: formData,
    });

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("resourcesUpdated"));
    }
    return res?.data || res;
  },
};
